import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; name: string; email: string; role: Role; workshopId: string; workshopName: string };
}

const BCRYPT_ROUNDS = 12;
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', BCRYPT_ROUNDS);

/**
 * Refresh tokens are hashed with SHA-256, not bcrypt: bcrypt only reads the first 72 bytes,
 * and every JWT starts with the same header, so different tokens could compare as equal.
 */
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
const safeEqual = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<Session> {
    const email = dto.email.toLowerCase().trim();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('E-mail already registered');

    const user = await this.prisma.user.create({
      data: {
        email,
        name: dto.name.trim(),
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        role: Role.OWNER,
        workshop: { create: { name: dto.workshopName.trim() } },
      },
    });
    return this.issue(user);
  }

  async login(dto: LoginDto): Promise<Session> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase().trim() } });
    const ok = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException('Invalid credentials'); // same answer: no user enumeration
    return this.issue(user);
  }

  /** Rotation with reuse detection: each refresh token works once; replaying an old one ends the session. */
  async refresh(refreshToken: string): Promise<Session> {
    let sub: string;
    try {
      ({ sub } = await this.jwt.verifyAsync(refreshToken, { secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET') }));
    } catch {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({ where: { id: sub } });
    if (!user?.refreshTokenHash) throw new UnauthorizedException();
    if (!safeEqual(sha256(refreshToken), user.refreshTokenHash)) {
      await this.prisma.user.update({ where: { id: user.id }, data: { refreshTokenHash: null } });
      throw new UnauthorizedException();
    }
    return this.issue(user);
  }

  async logout(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { refreshTokenHash: null } });
  }

  async hashPassword(password: string) {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  private async issue(user: User): Promise<Session> {
    const workshop = await this.prisma.workshop.findUniqueOrThrow({ where: { id: user.workshopId } });
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(
        { sub: user.id, role: user.role, wid: user.workshopId },
        { secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'), expiresIn: this.config.get<string>('JWT_ACCESS_TTL', '15m') },
      ),
      this.jwt.signAsync(
        { sub: user.id, jti: randomUUID() },
        { secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'), expiresIn: this.config.get<string>('JWT_REFRESH_TTL', '7d') },
      ),
    ]);
    await this.prisma.user.update({ where: { id: user.id }, data: { refreshTokenHash: sha256(refreshToken) } });
    return {
      accessToken,
      refreshToken,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, workshopId: user.workshopId, workshopName: workshop.name },
    };
  }
}
