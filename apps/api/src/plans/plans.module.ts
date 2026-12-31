import { BullModule, InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException, ConflictException, Controller, Get, Header, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlanStatus, Role } from '@prisma/client';
import { Queue } from 'bullmq';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsModule, ProjectsService } from '../projects/projects.module';
import { PdfService } from './pdf.service';
import type { PlanResult } from './plan-result';
import { PLANS_QUEUE, PlanProcessor, type SolveJob } from './plan.processor';

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly pdf: PdfService,
    @InjectQueue(PLANS_QUEUE) private readonly queue: Queue<SolveJob>,
  ) {}

  /** Queues an optimization. The API answers immediately; the client polls the plan for progress. */
  async create(user: AuthUser, projectId: string) {
    const project = await this.projects.get(user, projectId);
    if (!project.parts.length) throw new BadRequestException('Add parts before optimizing');

    // Re-optimizing replaces the current plan, so it's blocked once pieces have been cut.
    const cut = await this.prisma.planPiece.count({ where: { plan: { projectId }, cutAt: { not: null } } });
    if (cut) throw new ConflictException('This project is already in production');

    const plan = await this.prisma.plan.create({ data: { projectId, workshopId: user.workshopId } });
    await this.queue.add('solve', { planId: plan.id }, {
      jobId: plan.id, // idempotent: the same plan is never queued twice
      attempts: 3,
      backoff: { type: 'exponential', delay: 500 },
      removeOnComplete: 1000,
      removeOnFail: 1000,
    });
    return plan;
  }

  async get(user: AuthUser, id: string) {
    const plan = await this.prisma.plan.findFirst({
      where: { id, workshopId: user.workshopId },
      include: { project: { select: { id: true, name: true, customer: true, status: true } } },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    const [total, cut] = await Promise.all([
      this.prisma.planPiece.count({ where: { planId: id } }),
      this.prisma.planPiece.count({ where: { planId: id, cutAt: { not: null } } }),
    ]);
    return { ...plan, production: { total, cut } };
  }

  async pieces(user: AuthUser, id: string) {
    await this.get(user, id);
    return this.prisma.planPiece.findMany({
      where: { planId: id },
      select: { code: true, materialId: true, sheetIndex: true, slot: true, width: true, height: true, cutAt: true, part: { select: { id: true, label: true } } },
      orderBy: [{ materialId: 'asc' }, { sheetIndex: 'asc' }, { slot: 'asc' }],
    });
  }

  async planPdf(user: AuthUser, id: string) {
    const { result, meta } = await this.finished(user, id);
    return this.pdf.cuttingPlan(result, meta);
  }

  async labelsPdf(user: AuthUser, id: string) {
    const { result, meta } = await this.finished(user, id);
    const names = new Map(result.materials.map((m) => [m.materialId, `${m.name} ${m.thicknessMm}mm`]));
    const pieces = await this.prisma.planPiece.findMany({
      where: { planId: id },
      include: { part: { select: { label: true, edgeLong: true, edgeShort: true } } },
      orderBy: [{ materialId: 'asc' }, { sheetIndex: 'asc' }, { slot: 'asc' }],
    });
    return this.pdf.labels(
      pieces.map((p) => ({
        code: p.code, label: p.part.label, width: p.width, height: p.height, material: names.get(p.materialId) ?? '',
        sheetIndex: p.sheetIndex, edgeLong: p.part.edgeLong, edgeShort: p.part.edgeShort,
      })),
      meta,
    );
  }

  private async finished(user: AuthUser, id: string) {
    const plan = await this.get(user, id);
    if (plan.status !== PlanStatus.DONE || !plan.result) throw new ConflictException('Plan is not finished yet');
    const workshop = await this.prisma.workshop.findUniqueOrThrow({ where: { id: user.workshopId } });
    return {
      result: plan.result as unknown as PlanResult,
      meta: { project: plan.project.name, customer: plan.project.customer, workshop: workshop.name, date: plan.finishedAt ?? new Date() },
    };
  }
}

@ApiTags('plans')
@ApiBearerAuth()
@Controller()
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Roles(Role.OWNER)
  @Post('projects/:id/plans')
  create(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) projectId: string) {
    return this.plans.create(user, projectId);
  }

  @Get('plans/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.plans.get(user, id);
  }

  @Get('plans/:id/pieces')
  pieces(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.plans.pieces(user, id);
  }

  @Get('plans/:id/cutting-plan.pdf')
  @Header('Content-Type', 'application/pdf')
  async planPdf(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return new StreamableFile(await this.plans.planPdf(user, id), { disposition: 'inline; filename="cutting-plan.pdf"' });
  }

  @Get('plans/:id/labels.pdf')
  @Header('Content-Type', 'application/pdf')
  async labelsPdf(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return new StreamableFile(await this.plans.labelsPdf(user, id), { disposition: 'inline; filename="labels.pdf"' });
  }
}

@Module({
  imports: [BullModule.registerQueue({ name: PLANS_QUEUE }), ProjectsModule],
  controllers: [PlansController],
  providers: [PlansService, PlanProcessor, PdfService],
})
export class PlansModule {}
