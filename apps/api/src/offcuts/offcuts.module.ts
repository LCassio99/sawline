import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsInt, IsUUID, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/decorators';
import { MaterialsModule, MaterialsService } from '../materials/materials.module';
import { PrismaService } from '../prisma/prisma.service';

export class CreateOffcutDto {
  @ApiProperty() @IsUUID() materialId: string;
  @ApiProperty({ example: 1200 }) @IsInt() @Min(10) @Max(6000) width: number;
  @ApiProperty({ example: 600 }) @IsInt() @Min(10) @Max(6000) height: number;
}

/** Stock of reusable leftovers. Plans consume them first and add the new ones they produce. */
@Injectable()
export class OffcutsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly materials: MaterialsService,
  ) {}

  available(user: AuthUser, materialId?: string) {
    return this.prisma.offcut.findMany({
      where: { workshopId: user.workshopId, consumedByPlanId: null, ...(materialId ? { materialId } : {}) },
      include: { material: { select: { id: true, name: true, thicknessMm: true } }, producedBy: { select: { projectId: true } } },
      orderBy: [{ materialId: 'asc' }, { createdAt: 'desc' }],
    });
  }

  /** For offcuts already lying in the shop when you start using the system. */
  async create(user: AuthUser, dto: CreateOffcutDto) {
    await this.materials.get(user, dto.materialId);
    return this.prisma.offcut.create({
      data: { ...dto, workshopId: user.workshopId },
      include: { material: { select: { id: true, name: true, thicknessMm: true } }, producedBy: { select: { projectId: true } } },
    });
  }

  /** Thrown away, broken or used outside the system. */
  async discard(user: AuthUser, id: string) {
    const { count } = await this.prisma.offcut.deleteMany({ where: { id, workshopId: user.workshopId, consumedByPlanId: null } });
    if (!count) throw new NotFoundException('Offcut not found');
  }
}

@ApiTags('offcuts')
@ApiBearerAuth()
@Controller('offcuts')
export class OffcutsController {
  constructor(private readonly offcuts: OffcutsService) {}

  @Get()
  @ApiQuery({ name: 'materialId', required: false })
  list(@CurrentUser() user: AuthUser, @Query('materialId') materialId?: string) {
    return this.offcuts.available(user, materialId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOffcutDto) {
    return this.offcuts.create(user, dto);
  }

  @HttpCode(204)
  @Delete(':id')
  discard(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.offcuts.discard(user, id);
  }
}

@Module({ imports: [MaterialsModule], controllers: [OffcutsController], providers: [OffcutsService] })
export class OffcutsModule {}
