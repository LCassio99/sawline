import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Plan, PlanStatus, Prisma, ProjectStatus } from '@prisma/client';
import { optimize, quote, reusableOffcuts, stockSavings, type EdgeBanding, type PieceInput } from '@sawline/optimizer';
import { Job } from 'bullmq';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { MaterialResult, PlanResult } from './plan-result';

export const PLANS_QUEUE = 'plans';
export interface SolveJob {
  planId: string;
}

/** Thrown when another plan took an offcut while this one was solving. BullMQ retries the job. */
export class StockChangedError extends Error {}

// 8 chars from an alphabet without look-alikes (no 0/O, 1/I): easy to type if a label won't scan.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const pieceCode = () => Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join('');

/**
 * Solves a plan in the background:
 *  1. replace the project's previous plan (its consumed offcuts go back to stock);
 *  2. optimize each material separately, using its offcuts in stock first;
 *  3. in one transaction: claim the offcuts used, store the new reusable offcuts,
 *     create one row per physical piece (for labels and the shop floor), save the result.
 */
@Processor(PLANS_QUEUE, { concurrency: 2 })
export class PlanProcessor extends WorkerHost {
  private readonly log = new Logger(PlanProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<SolveJob>): Promise<void> {
    const { planId } = job.data;
    const plan = await this.prisma.plan.findUnique({
      where: { id: planId },
      include: { workshop: true, project: { include: { parts: { include: { material: true }, orderBy: { position: 'asc' } } } } },
    });
    if (!plan) return; // deleted while queued

    try {
      await this.prisma.plan.update({ where: { id: planId }, data: { status: PlanStatus.RUNNING, progress: 0 } });
      await this.replacePreviousPlans(plan);

      const { workshop, project } = plan;
      const byMaterial = new Map<string, typeof project.parts>();
      for (const part of project.parts) byMaterial.set(part.materialId, [...(byMaterial.get(part.materialId) ?? []), part]);

      const materials: MaterialResult[] = [];
      const claims: string[] = [];
      const newOffcuts: { materialId: string; width: number; height: number }[] = [];
      const pieces: { code: string; partId: string; materialId: string; sheetIndex: number; slot: number; width: number; height: number }[] = [];

      let done = 0;
      for (const [materialId, parts] of byMaterial) {
        const m = parts[0].material;
        const sheet = { width: m.sheetWidth, height: m.sheetHeight, kerf: m.kerf, trim: m.trim };
        const stock = await this.prisma.offcut.findMany({
          where: { workshopId: workshop.id, materialId, consumedByPlanId: null },
          select: { id: true, width: true, height: true },
        });
        const input: PieceInput[] = parts.map((p) => ({ id: p.id, label: p.label, width: p.width, height: p.height, quantity: p.quantity, keepGrain: p.keepGrain }));
        const banding: EdgeBanding = Object.fromEntries(parts.map((p) => [p.id, { long: p.edgeLong, short: p.edgeShort }]));

        const cut = optimize(input, sheet, { stock });
        const reusable = reusableOffcuts(cut, { width: workshop.minOffcutWidth, height: workshop.minOffcutHeight });

        claims.push(...cut.stockUsed);
        newOffcuts.push(...reusable.map((r) => ({ materialId, width: r.width, height: r.height })));
        cut.sheets.forEach((s, sheetIndex) =>
          s.placements.forEach((p, slot) => pieces.push({ code: pieceCode(), partId: p.pieceId, materialId, sheetIndex, slot, width: p.width, height: p.height })));

        materials.push({
          materialId,
          name: m.name,
          thicknessMm: m.thicknessMm,
          sheet,
          pricePerSheet: m.pricePerSheet,
          plan: cut,
          quote: quote(cut, input, { sheet: m.pricePerSheet, edgeBandingPerMeter: workshop.edgeBandingPerMeter, cuttingPerMeter: workshop.cuttingPerMeter }, banding),
          savings: stockSavings(cut, sheet, m.pricePerSheet),
          offcutsProduced: reusable.length,
        });

        done++;
        const progress = Math.round((done / byMaterial.size) * 90);
        await Promise.all([job.updateProgress(progress), this.prisma.plan.update({ where: { id: planId }, data: { progress } })]);
      }

      const result = this.summarize(workshop.currency, materials);

      await this.prisma.$transaction(async (tx) => {
        // Claim only offcuts that are still free. If another plan took one meanwhile, retry from scratch.
        const { count } = await tx.offcut.updateMany({ where: { id: { in: claims }, consumedByPlanId: null }, data: { consumedByPlanId: planId } });
        if (count !== claims.length) throw new StockChangedError('Offcut stock changed during optimization');

        await tx.offcut.createMany({ data: newOffcuts.map((o) => ({ ...o, workshopId: workshop.id, producedByPlanId: planId })) });
        await tx.planPiece.createMany({ data: pieces.map((p) => ({ ...p, planId })) });
        await tx.plan.update({
          where: { id: planId },
          data: { status: PlanStatus.DONE, progress: 100, result: result as unknown as Prisma.InputJsonValue, finishedAt: new Date(), error: null },
        });
        if (project.status === ProjectStatus.DRAFT) await tx.project.update({ where: { id: project.id }, data: { status: ProjectStatus.QUOTED } });
      });
      await job.updateProgress(100);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const willRetry = e instanceof StockChangedError && job.attemptsMade + 1 < (job.opts.attempts ?? 1);
      this.log.warn(`Plan ${planId} failed (${willRetry ? 'retrying' : 'final'}): ${message}`);
      await this.prisma.plan.update({
        where: { id: planId },
        data: willRetry ? { status: PlanStatus.QUEUED, progress: 0 } : { status: PlanStatus.FAILED, error: message },
      });
      if (willRetry) throw e; // let BullMQ retry with backoff
    }
  }

  /**
   * A project has one current plan. Older plans are deleted: offcuts they consumed are released
   * (FK set null) and unused offcuts they produced are removed, since they were never cut.
   */
  private async replacePreviousPlans(plan: Plan) {
    const previous = await this.prisma.plan.findMany({ where: { projectId: plan.projectId, id: { not: plan.id } }, select: { id: true } });
    if (!previous.length) return;
    const ids = previous.map((p) => p.id);
    await this.prisma.$transaction([
      this.prisma.offcut.deleteMany({ where: { producedByPlanId: { in: ids }, consumedByPlanId: null } }),
      this.prisma.plan.deleteMany({ where: { id: { in: ids } } }),
    ]);
  }

  private summarize(currency: string, materials: MaterialResult[]): PlanResult {
    const sum = (f: (m: MaterialResult) => number) => materials.reduce((s, m) => s + f(m), 0);
    const sheetArea = sum((m) => m.plan.sheets.reduce((a, s) => a + s.width * s.height, 0));
    const usedArea = sum((m) => m.plan.sheets.reduce((a, s) => a + s.usedArea, 0));
    return {
      currency,
      materials,
      totals: {
        pieces: sum((m) => m.plan.totalPieces),
        newSheets: sum((m) => m.plan.newSheets),
        stockSheets: sum((m) => m.plan.stockUsed.length),
        cutLength: sum((m) => m.plan.cutLength),
        utilization: sheetArea ? usedArea / sheetArea : 0,
        cost: Math.round(sum((m) => m.quote.total) * 100) / 100,
        savings: Math.round(sum((m) => m.savings) * 100) / 100,
      },
    };
  }
}
