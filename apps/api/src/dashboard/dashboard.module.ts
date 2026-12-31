import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlanStatus } from '@prisma/client';
import { AuthUser, CurrentUser } from '../common/decorators';
import type { PlanResult } from '../plans/plan-result';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async get(user: AuthUser) {
    const wid = user.workshopId;
    const weekAgo = new Date(Date.now() - 7 * 864e5);
    const monthAgo = new Date(Date.now() - 30 * 864e5);

    const [byStatus, offcuts, cutThisWeek, recentPlans, inProduction] = await Promise.all([
      this.prisma.project.groupBy({ by: ['status'], where: { workshopId: wid }, _count: true }),
      this.prisma.offcut.findMany({ where: { workshopId: wid, consumedByPlanId: null }, select: { width: true, height: true } }),
      this.prisma.planPiece.count({ where: { plan: { workshopId: wid }, cutAt: { gte: weekAgo } } }),
      this.prisma.plan.findMany({ where: { workshopId: wid, status: PlanStatus.DONE, finishedAt: { gte: monthAgo } }, select: { result: true } }),
      this.prisma.plan.findMany({
        where: { workshopId: wid, status: PlanStatus.DONE, project: { status: 'IN_PRODUCTION' } },
        select: { id: true, project: { select: { id: true, name: true, customer: true } }, _count: { select: { pieces: true } } },
        take: 5,
        orderBy: { finishedAt: 'desc' },
      }),
    ]);

    // Area-weighted yield and money saved by offcuts over the last 30 days.
    let sheets = 0, savings = 0, area = 0, used = 0;
    for (const { result } of recentPlans) {
      const r = result as unknown as PlanResult | null;
      if (!r) continue;
      sheets += r.totals.newSheets;
      savings += r.totals.savings;
      for (const m of r.materials) for (const s of m.plan.sheets) { area += s.width * s.height; used += s.usedArea; }
    }
    const cutCounts = await Promise.all(
      inProduction.map((p) => this.prisma.planPiece.count({ where: { planId: p.id, cutAt: { not: null } } })),
    );

    return {
      projects: Object.fromEntries(byStatus.map((s) => [s.status, s._count])),
      offcutsInStock: { count: offcuts.length, areaM2: Math.round(offcuts.reduce((a, o) => a + o.width * o.height, 0) / 1e4) / 100 },
      piecesCutThisWeek: cutThisWeek,
      last30Days: { plans: recentPlans.length, newSheets: sheets, savings: Math.round(savings * 100) / 100, utilization: area ? used / area : 0 },
      inProduction: inProduction.map((p, i) => ({ planId: p.id, ...p.project, total: p._count.pieces, cut: cutCounts[i] })),
    };
  }
}

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.dashboard.get(user);
  }
}

@Module({ controllers: [DashboardController], providers: [DashboardService] })
export class DashboardModule {}
