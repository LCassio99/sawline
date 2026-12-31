import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags, PartialType } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export class CreateMaterialDto {
  @ApiProperty({ example: 'MDF White' }) @IsString() @MinLength(2) @MaxLength(60) name: string;
  @ApiProperty({ example: 18 }) @IsInt() @Min(1) @Max(100) thicknessMm: number;
  @ApiProperty({ example: 2750 }) @IsInt() @Min(100) @Max(6000) sheetWidth: number;
  @ApiProperty({ example: 1850 }) @IsInt() @Min(100) @Max(6000) sheetHeight: number;
  @ApiProperty({ example: 3 }) @IsOptional() @IsNumber() @Min(0) @Max(20) kerf?: number;
  @ApiProperty({ example: 10 }) @IsOptional() @IsInt() @Min(0) @Max(100) trim?: number;
  @ApiProperty({ example: false }) @IsOptional() @IsBoolean() hasGrain?: boolean;
  @ApiProperty({ example: 300 }) @IsNumber() @Min(0) @Max(1e6) pricePerSheet: number;
}

export class UpdateMaterialDto extends PartialType(CreateMaterialDto) {}

@Injectable()
export class MaterialsService {
  constructor(private readonly prisma: PrismaService) {}

  list(user: AuthUser) {
    return this.prisma.material.findMany({
      where: { workshopId: user.workshopId, archived: false },
      orderBy: [{ name: 'asc' }, { thicknessMm: 'asc' }],
      include: { _count: { select: { offcuts: { where: { consumedByPlanId: null } } } } },
    });
  }

  /** Every lookup is scoped to the caller's workshop: another shop's id simply isn't found. */
  async get(user: AuthUser, id: string) {
    const m = await this.prisma.material.findFirst({ where: { id, workshopId: user.workshopId } });
    if (!m) throw new NotFoundException('Material not found');
    return m;
  }

  create(user: AuthUser, dto: CreateMaterialDto) {
    return this.prisma.material.create({ data: { ...dto, workshopId: user.workshopId } });
  }

  async update(user: AuthUser, id: string, dto: UpdateMaterialDto) {
    await this.get(user, id);
    return this.prisma.material.update({ where: { id }, data: dto });
  }

  /** Archive instead of delete: old projects and plans still reference the material. */
  async archive(user: AuthUser, id: string) {
    await this.get(user, id);
    await this.prisma.material.update({ where: { id }, data: { archived: true } });
  }
}

@ApiTags('materials')
@ApiBearerAuth()
@Controller('materials')
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.materials.list(user);
  }

  @Roles(Role.OWNER)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateMaterialDto) {
    return this.materials.create(user, dto);
  }

  @Roles(Role.OWNER)
  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMaterialDto) {
    return this.materials.update(user, id, dto);
  }

  @Roles(Role.OWNER)
  @HttpCode(204)
  @Delete(':id')
  archive(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.materials.archive(user, id);
  }
}

@Module({ controllers: [MaterialsController], providers: [MaterialsService], exports: [MaterialsService] })
export class MaterialsModule {}
