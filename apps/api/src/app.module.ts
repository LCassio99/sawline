import { BullModule } from '@nestjs/bullmq';
import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard, RolesGuard } from './auth/guards';
import { Public } from './common/decorators';
import { DashboardModule } from './dashboard/dashboard.module';
import { MaterialsModule } from './materials/materials.module';
import { OffcutsModule } from './offcuts/offcuts.module';
import { PlansModule } from './plans/plans.module';
import { PrismaModule, PrismaService } from './prisma/prisma.service';
import { ProjectsModule } from './projects/projects.module';
import { ShopfloorModule } from './shopfloor/shopfloor.module';
import { WorkshopModule } from './workshop/workshop.module';

@ApiTags('health')
@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}

/** Accepts redis://user:pass@host:port and rediss:// (TLS), as given by most hosts. */
function redisConnection(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username || undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    tls: u.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 120 }], skipIf: () => process.env.NODE_ENV === 'test' }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ connection: redisConnection(config.get('REDIS_URL', 'redis://localhost:6379')) }),
    }),
    PrismaModule,
    AuthModule,
    WorkshopModule,
    MaterialsModule,
    OffcutsModule,
    ProjectsModule,
    PlansModule,
    ShopfloorModule,
    DashboardModule,
  ],
  controllers: [HealthController],
  providers: [
    // Order matters: rate limit, then authenticate, then authorize.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
