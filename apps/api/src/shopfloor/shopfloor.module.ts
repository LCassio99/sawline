import { Body, Controller, HttpCode, Injectable, Module, NotFoundException, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ProjectStatus } from '@prisma/client';
import { IsString, Matches } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export class ScanDto {
  @ApiProperty({ example: 'K7Q2M9XA', description: 'Code printed on the label (QR or typed)' })
  @IsString()
  @Matches(/^[2-9A-HJ-NP-Z]{8}$/i, { message: 'invalid label code' })
  code: string;
}

/**
 * The shop floor scans a label when a piece comes off the saw. Operators and owners can scan.
 * The first cut moves the project to IN_PRODUCTION; the last one moves it to DONE.
 */
@Injectable()
export class ShopfloorService {
  constructor(private readonly prisma: PrismaService) {}

  async mark(user: AuthUser, rawCode: string, cut: boolean) {
    const code = rawCode.toUpperCase();
    const piece = await this.prisma.planPiece.findFirst({
      where: { code, plan: { workshopId: user.workshopId } }, // other workshops' labels don't exist for you
      include: { part: { select: { label: true } }, plan: { select: { id: true, projectId: true, project: { select: { name: true, customer: true, status: true } } } } },
    });
    if (!piece) throw new NotFoundException('Label not found');

    const alreadyCut = piece.cutAt !== null;
    if (cut !== alreadyCut) {
      await this.prisma.planPiece.update({
        where: { id: piece.id },
        data: cut ? { cutAt: new Date(), cutById: user.id } : { cutAt: null, cutById: null },
      });
    }

    const [total, done] = await Promise.all([
      this.prisma.planPiece.count({ where: { planId: piece.planId } }),
      this.prisma.planPiece.count({ where: { planId: piece.planId, cutAt: { not: null } } }),
    ]);
    const status = done === 0 ? ProjectStatus.QUOTED : done === total ? ProjectStatus.DONE : ProjectStatus.IN_PRODUCTION;
    if (status !== piece.plan.project.status) await this.prisma.project.update({ where: { id: piece.plan.projectId }, data: { status } });

    return {
      code,
      label: piece.part.label,
      width: piece.width,
      height: piece.height,
      sheetIndex: piece.sheetIndex,
      planId: piece.plan.id,
      project: piece.plan.project.name,
      customer: piece.plan.project.customer,
      alreadyCut: cut && alreadyCut,
      progress: { done, total },
    };
  }
}

@ApiTags('shopfloor')
@ApiBearerAuth()
@Controller('shopfloor')
export class ShopfloorController {
  constructor(private readonly shopfloor: ShopfloorService) {}

  @HttpCode(200)
  @Post('scan')
  scan(@CurrentUser() user: AuthUser, @Body() dto: ScanDto) {
    return this.shopfloor.mark(user, dto.code, true);
  }

  @HttpCode(200)
  @Post('undo')
  undo(@CurrentUser() user: AuthUser, @Body() dto: ScanDto) {
    return this.shopfloor.mark(user, dto.code, false);
  }
}

@Module({ controllers: [ShopfloorController], providers: [ShopfloorService] })
export class ShopfloorModule {}
