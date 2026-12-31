import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ProjectStatus, Role } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export class CreateProjectDto {
  @ApiProperty({ example: 'Kitchen — Souza family' }) @IsString() @MinLength(2) @MaxLength(100) name: string;
  @ApiProperty({ example: 'Ana Souza' }) @IsString() @MinLength(2) @MaxLength(100) customer: string;
}

export class UpdateProjectDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(100) customer?: string;
  @ApiPropertyOptional({ enum: ProjectStatus }) @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
}

export class PartDto {
  @ApiProperty() @IsUUID() materialId: string;
  @ApiProperty({ example: 'Side' }) @IsString() @MinLength(1) @MaxLength(60) label: string;
  @ApiProperty({ example: 720 }) @IsInt() @Min(1) @Max(6000) width: number;
  @ApiProperty({ example: 560 }) @IsInt() @Min(1) @Max(6000) height: number;
  @ApiProperty({ example: 2 }) @IsInt() @Min(1) @Max(999) quantity: number;
  @ApiProperty() @IsBoolean() keepGrain: boolean;
  @ApiProperty({ minimum: 0, maximum: 2 }) @IsInt() @Min(0) @Max(2) edgeLong: number;
  @ApiProperty({ minimum: 0, maximum: 2 }) @IsInt() @Min(0) @Max(2) edgeShort: number;
}

export class ReplacePartsDto {
  @ApiProperty({ type: [PartDto] })
  @ValidateNested({ each: true })
  @Type(() => PartDto)
  @ArrayMaxSize(1000)
  parts: PartDto[];
}

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  list(user: AuthUser) {
    return this.prisma.project.findMany({
      where: { workshopId: user.workshopId },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { parts: true } },
        plans: { select: { id: true, status: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
  }

  async get(user: AuthUser, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, workshopId: user.workshopId },
      include: {
        parts: { orderBy: { position: 'asc' } },
        plans: { select: { id: true, status: true, progress: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  create(user: AuthUser, dto: CreateProjectDto) {
    return this.prisma.project.create({ data: { ...dto, workshopId: user.workshopId } });
  }

  async update(user: AuthUser, id: string, dto: UpdateProjectDto) {
    await this.assertOwned(user, id);
    return this.prisma.project.update({ where: { id }, data: dto });
  }

  /**
   * Deleting a project releases the offcuts its plans consumed (FK set to null) and removes
   * the unused offcuts its plans produced, since they were never physically cut.
   */
  async remove(user: AuthUser, id: string) {
    await this.assertOwned(user, id);
    await this.prisma.$transaction([
      this.prisma.offcut.deleteMany({ where: { workshopId: user.workshopId, consumedByPlanId: null, producedBy: { projectId: id } } }),
      this.prisma.project.delete({ where: { id } }),
    ]);
  }

  /**
   * The editor sends the whole parts list; we replace it in one transaction.
   * Every material must belong to this workshop, or another shop's material id could be used.
   */
  async replaceParts(user: AuthUser, id: string, parts: PartDto[]) {
    await this.assertOwned(user, id);
    const materialIds = [...new Set(parts.map((p) => p.materialId))];
    const owned = await this.prisma.material.count({ where: { id: { in: materialIds }, workshopId: user.workshopId } });
    if (owned !== materialIds.length) throw new BadRequestException('Unknown material');

    // Pieces already cut can't be "un-edited": the plan is frozen once production starts.
    const cut = await this.prisma.planPiece.count({ where: { plan: { projectId: id }, cutAt: { not: null } } });
    if (cut) throw new ConflictException('This project is already in production');

    // A plan describes the parts it was made from. New parts make it stale, so it is dropped:
    // offcuts it consumed go back to stock (FK set null), unused offcuts it produced disappear.
    await this.prisma.$transaction([
      this.prisma.offcut.deleteMany({ where: { producedBy: { projectId: id }, consumedByPlanId: null } }),
      this.prisma.plan.deleteMany({ where: { projectId: id } }),
      this.prisma.part.deleteMany({ where: { projectId: id } }),
      this.prisma.part.createMany({ data: parts.map((p, position) => ({ ...p, projectId: id, position })) }),
      this.prisma.project.update({ where: { id }, data: { status: ProjectStatus.DRAFT } }),
    ]);
    return this.get(user, id);
  }

  async assertOwned(user: AuthUser, id: string) {
    const exists = await this.prisma.project.count({ where: { id, workshopId: user.workshopId } });
    if (!exists) throw new NotFoundException('Project not found');
  }
}

@ApiTags('projects')
@ApiBearerAuth()
@Roles(Role.OWNER)
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.projects.list(user);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto) {
    return this.projects.create(user, dto);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.get(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectDto) {
    return this.projects.update(user, id, dto);
  }

  @HttpCode(204)
  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.remove(user, id);
  }

  @Put(':id/parts')
  replaceParts(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplacePartsDto) {
    return this.projects.replaceParts(user, id, dto.parts);
  }
}

@Module({ controllers: [ProjectsController], providers: [ProjectsService], exports: [ProjectsService] })
export class ProjectsModule {}
