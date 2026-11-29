import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

interface LoginAttemptRecord {
  count: number;
  lockedUntil?: number;
}

export interface AuthRequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly failedAttempts = new Map<string, LoginAttemptRecord>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly auditService: AuditService,
  ) { }

  async register(dto: RegisterDto, meta?: AuthRequestMeta) {
    if (dto.role === UserRole.SUPER_ADMIN || dto.role === UserRole.STUDENT) {
      throw new ForbiddenException(
        'Public registration cannot create Super Admin or Student accounts. Students are provisioned by their institution.',
      );
    }

    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email,
        passwordHash,
        role: dto.role,
        isActive: true,
      },
    });

    await this.auditService.log({
      actorUserId: user.id,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user.id,
      metadata: { role: user.role },
    });

    const tokens = await this.issueAndPersistTokens(user.id, user.email, user.role, meta);
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: this.mapAuthUser(user),
    };
  }

  async login(dto: LoginDto, meta?: AuthRequestMeta) {
    const rawIdentifier = (dto.studentId || dto.email || '').trim();
    if (!rawIdentifier) {
      throw new UnauthorizedException('Email or Student ID is required');
    }
    const lockKey = `${rawIdentifier.toLowerCase()}:${meta?.ipAddress ?? 'unknown'}`;
    this.assertNotLocked(lockKey);

    let user = null;
    if (dto.studentId || !rawIdentifier.includes('@')) {
      const student = await this.prisma.student.findUnique({
        where: { studentNumber: rawIdentifier },
        include: {
          user: {
            include: {
              adminMapping: { select: { institutionId: true } },
              issuerProfile: { select: { id: true, institutionId: true, status: true } },
              studentProfile: { select: { id: true, institutionId: true } },
            },
          },
        },
      });
      user = student?.user ?? null;
    } else {
      user = await this.prisma.user.findUnique({
        where: { email: rawIdentifier.toLowerCase() },
        include: {
          adminMapping: { select: { institutionId: true } },
          issuerProfile: { select: { id: true, institutionId: true, status: true } },
          studentProfile: { select: { id: true, institutionId: true } },
        },
      });
    }

    if (!user) {
      this.recordFailedAttempt(lockKey);
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new ForbiddenException(
        'Your account is pending approval or suspended. Contact an administrator.',
      );
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);
    if (!passwordValid) {
      this.recordFailedAttempt(lockKey);
      throw new UnauthorizedException('Invalid credentials');
    }

    this.failedAttempts.delete(lockKey);

    await this.auditService.log({
      actorUserId: user.id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
    });

    const tokens = await this.issueAndPersistTokens(user.id, user.email, user.role, meta);
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: this.mapAuthUser(user),
    };
  }

  async refresh(refreshToken: string | undefined, meta?: AuthRequestMeta) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token missing');
    }

    let payload: { sub: string; email: string; role: string };
    try {
      payload = await this.jwtService.verifyAsync<{ sub: string; email: string; role: string }>(
        refreshToken,
        { secret: this.config.get<string>('JWT_REFRESH_SECRET') },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const tokenHash = computeSha256Hex(Buffer.from(refreshToken, 'utf-8'));
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (stored) {
      // Reuse detection: if an already-revoked token is replayed, revoke all user sessions
      if (stored.revokedAt) {
        this.logger.warn(`Refresh token reuse detected for user ${stored.userId}`);
        await this.prisma.refreshToken.updateMany({
          where: { userId: stored.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException('Refresh token has been revoked');
      }

      if (stored.expiresAt < new Date()) {
        throw new UnauthorizedException('Refresh token expired');
      }
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid or inactive user');
    }

    const nextTokens = await this.issueAndPersistTokens(user.id, user.email, user.role, meta);
    const nextHash = computeSha256Hex(Buffer.from(nextTokens.refreshToken, 'utf-8'));

    if (stored) {
      await this.prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date(), replacedByTokenHash: nextHash },
      });
    }

    return nextTokens;
  }

  async logout(userId: string, refreshToken?: string): Promise<{ message: string }> {
    if (refreshToken) {
      const tokenHash = computeSha256Hex(Buffer.from(refreshToken, 'utf-8'));
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.auditService.log({
      actorUserId: userId,
      action: 'USER_LOGOUT',
      entityType: 'User',
      entityId: userId,
    });

    return { message: 'Logged out successfully' };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await argon2.hash(newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    // Revoke all existing refresh tokens so other sessions are invalidated
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditService.log({
      actorUserId: userId,
      action: 'USER_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: userId,
    });

    return { message: 'Password changed successfully' };
  }

  async getMe(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        adminMapping: { select: { institutionId: true } },
        issuerProfile: { select: { id: true, institutionId: true, status: true } },
        studentProfile: { select: { id: true, institutionId: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return this.mapAuthUser(user);
  }

  private assertNotLocked(lockKey: string): void {
    const record = this.failedAttempts.get(lockKey);
    if (!record?.lockedUntil) return;

    if (Date.now() < record.lockedUntil) {
      const minsLeft = Math.max(1, Math.ceil((record.lockedUntil - Date.now()) / 60000));
      throw new HttpException(
        `Too many failed login attempts. Please try again in ${minsLeft} minute(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.failedAttempts.delete(lockKey);
  }

  private recordFailedAttempt(lockKey: string): void {
    const maxAttempts = this.config.get<number>('AUTH_MAX_FAILED_ATTEMPTS', 10);
    const lockoutMinutes = this.config.get<number>('AUTH_LOCKOUT_MINUTES', 5);
    const current = this.failedAttempts.get(lockKey) ?? { count: 0 };
    const nextCount = current.count + 1;

    if (nextCount >= maxAttempts) {
      this.failedAttempts.set(lockKey, {
        count: nextCount,
        lockedUntil: Date.now() + lockoutMinutes * 60 * 1000,
      });
    } else {
      this.failedAttempts.set(lockKey, { count: nextCount });
    }
  }

  private async issueAndPersistTokens(
    userId: string,
    email: string,
    role: UserRole,
    meta?: AuthRequestMeta,
  ) {
    const payload = { sub: userId, email, role };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      }),
      this.jwtService.signAsync(payload, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
      }),
    ]);

    const tokenHash = computeSha256Hex(Buffer.from(refreshToken, 'utf-8'));
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      },
    });

    return { accessToken, refreshToken };
  }

  private mapAuthUser(user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    isActive: boolean;
    adminMapping?: { institutionId: string } | null;
    issuerProfile?: { id: string; institutionId: string; status: string } | null;
    studentProfile?: { id: string; institutionId: string } | null;
  }): AuthUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      institutionId:
        user.adminMapping?.institutionId ??
        user.issuerProfile?.institutionId ??
        user.studentProfile?.institutionId,
      studentId: user.studentProfile?.id,
      issuerId: user.issuerProfile?.id,
      issuerStatus: user.issuerProfile?.status,
    };
  }
}
