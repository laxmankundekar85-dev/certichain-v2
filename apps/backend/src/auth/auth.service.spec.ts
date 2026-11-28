import { ConflictException, ForbiddenException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: jest.Mock; create: jest.Mock };
    refreshToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let jwtService: { signAsync: jest.Mock; verifyAsync: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn() },
      refreshToken: {
        create: jest.fn().mockResolvedValue({ id: 'rt-1' }),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    jwtService = {
      signAsync: jest
        .fn()
        .mockResolvedValueOnce('access-tok')
        .mockResolvedValueOnce('refresh-tok')
        .mockResolvedValue('next-tok'),
      verifyAsync: jest.fn(),
    };

    const configMock = {
      get: jest.fn((key: string, def?: unknown) => {
        const map: Record<string, unknown> = {
          JWT_ACCESS_SECRET: 'test-access-secret-at-least-32-characters',
          JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-characters',
          AUTH_MAX_FAILED_ATTEMPTS: 3,
          AUTH_LOCKOUT_MINUTES: 15,
        };
        return key in map ? map[key] : def;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configMock },
        { provide: AuditService, useValue: { log: jest.fn() } },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should block SUPER_ADMIN public registration', async () => {
    await expect(
      service.register({
        name: 'Hacker',
        email: 'hacker@test.com',
        password: 'Password@123',
        role: UserRole.SUPER_ADMIN,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject duplicate email registration', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'u1' });
    await expect(
      service.register({
        name: 'Dup',
        email: 'dup@test.com',
        password: 'Password@123',
        role: UserRole.EMPLOYER,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should lock out after max consecutive failed login attempts', async () => {
    const hash = await argon2.hash('Correct@123');
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      name: 'User',
      email: 'lock@test.com',
      passwordHash: hash,
      role: UserRole.STUDENT,
      isActive: true,
    });

    for (let i = 0; i < 3; i++) {
      await expect(
        service.login({ email: 'lock@test.com', password: 'WrongPassword' }),
      ).rejects.toThrow();
    }

    try {
      await service.login({ email: 'lock@test.com', password: 'Correct@123' });
      fail('Expected lockout exception');
    } catch (err: unknown) {
      expect((err as { getStatus: () => number }).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it('should rotate refresh token and revoke all sessions on token reuse', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'u1',
      email: 'user@test.com',
      role: UserRole.STUDENT,
    });
    prisma.refreshToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'u1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60000),
    });

    await expect(service.refresh('reused-refresh-token')).rejects.toThrow();
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', revokedAt: null } }),
    );
  });

  it('should revoke refresh token on logout', async () => {
    const res = await service.logout('u1', 'some-refresh-token');
    expect(res.message).toBe('Logged out successfully');
    expect(prisma.refreshToken.updateMany).toHaveBeenCalled();
  });

  it('should block public self-registration for STUDENT role', async () => {
    await expect(
      service.register({
        name: 'Self Student',
        email: 'self@student.edu',
        password: 'StrongPassword123!',
        role: UserRole.STUDENT,
      }),
    ).rejects.toThrow();
  });

  it('should authenticate a student using their unique Student ID (studentNumber)', async () => {
    const hash = await argon2.hash('StudentPass@123');
    (prisma as any).student = {
      findUnique: jest.fn().mockResolvedValue({
        id: 'stu-1',
        studentNumber: 'DEMO-2024-001',
        user: {
          id: 'u-stu',
          name: 'John Doe',
          email: 'student@demo-college.edu',
          passwordHash: hash,
          role: UserRole.STUDENT,
          isActive: true,
          studentProfile: { id: 'stu-1', institutionId: 'inst-1' },
        },
      }),
    };

    const res = await service.login({ email: 'DEMO-2024-001', password: 'StudentPass@123' });
    expect(res.user.email).toBe('student@demo-college.edu');
    expect((prisma as any).student.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { studentNumber: 'DEMO-2024-001' } }),
    );
  });
});

