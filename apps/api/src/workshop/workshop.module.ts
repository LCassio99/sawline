import { Body, ConflictException, Controller, Get, Injectable, Module, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuthService } from '../auth/auth.service';
import { CreateUserDto } from '../auth/dto/auth.dto';
import { AuthUser, CurrentUser, Roles } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

export class UpdateWorkshopDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @ApiPropertyOptional({ example: 'BRL' }) @IsOptional() @Matches(/^[A-Z]{3}$/) currency?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(1e5) edgeBandingPerMeter?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) @Max(1e5) cuttingPerMeter?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(50) @Max(3000) minOffcutWidth?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(50) @Max(3000) minOffcutHeight?: number;
}

const PUBLIC_USER = { id: true, name: true, email: true, role: true, createdAt: true } as const;

@Injectable()
export class WorkshopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  get(user: AuthUser) {
    return this.prisma.workshop.findUniqueOrThrow({ where: { id: user.workshopId } });
  }

  update(user: AuthUser, dto: UpdateWorkshopDto) {
    return this.prisma.workshop.update({ where: { id: user.workshopId }, data: dto });
  }

  users(user: AuthUser) {
    return this.prisma.user.findMany({ where: { workshopId: user.workshopId }, select: PUBLIC_USER, orderBy: { createdAt: 'asc' } });
  }

  async createUser(owner: AuthUser, dto: CreateUserDto) {
    const email = dto.email.toLowerCase().trim();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('E-mail already registered');
    return this.prisma.user.create({
      data: { email, name: dto.name.trim(), role: dto.role, passwordHash: await this.auth.hashPassword(dto.password), workshopId: owner.workshopId },
      select: PUBLIC_USER,
    });
  }
}

@ApiTags('workshop')
@ApiBearerAuth()
@Controller('workshop')
export class WorkshopController {
  constructor(private readonly workshop: WorkshopService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.workshop.get(user);
  }

  @Roles(Role.OWNER)
  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateWorkshopDto) {
    return this.workshop.update(user, dto);
  }

  @Roles(Role.OWNER)
  @Get('users')
  users(@CurrentUser() user: AuthUser) {
    return this.workshop.users(user);
  }

  @Roles(Role.OWNER)
  @Post('users')
  createUser(@CurrentUser() user: AuthUser, @Body() dto: CreateUserDto) {
    return this.workshop.createUser(user, dto);
  }
}

@Module({ controllers: [WorkshopController], providers: [WorkshopService] })
export class WorkshopModule {}

