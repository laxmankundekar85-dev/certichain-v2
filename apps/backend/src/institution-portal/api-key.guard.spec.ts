import {
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApprovalStatus, UserRole } from '@prisma/client';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { ApiKeyGuard } from './guards/api-key.guard';

describe('ApiKeyGuard (ERP Machine-to-Machine Auth)', () => {
  const rawKey = 'cc_live_test_secret_key_123456';
  const keyHash = computeSha256Hex(Buffer.from(rawKey, 'utf-8'));

  const makeGuard = (opts?: {
    record?: any;
    requiredScopes?: string[];
  }) => {
    const prisma: any = {
      institutionApiKey: {
        findUnique: jest.fn().mockResolvedValue(
          opts && 'record' in opts
            ? opts.record
            : {
                id: 'key-1',
                name: 'SIS Integration',
                institutionId: 'inst-1',
                createdByUserId: 'admin-1',
                keyHash,
                scopes: ['certificates:read', 'certificates:issue'],
                rateLimitPerMin: 2,
                revokedAt: null,
                institution: {
                  id: 'inst-1',
                  officialEmail: 'admin@demo.edu',
                  approvalStatus: ApprovalStatus.APPROVED,
                },
              },
        ),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const reflector: any = {
      getAllAndOverride: jest.fn().mockReturnValue(opts?.requiredScopes ?? ['certificates:read']),
    };
    const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
    return { guard: new ApiKeyGuard(prisma, reflector, audit), prisma, audit };
  };

  const makeCtx = (headers: Record<string, string | undefined>) => {
    const req: any = { headers, method: 'GET', url: '/api/v3/erp/certificates' };
    return {
      req,
      ctx: {
        switchToHttp: () => ({ getRequest: () => req }),
        getHandler: () => ({}),
        getClass: () => ({}),
      } as any,
    };
  };

  it('authenticates valid API key and scopes req.user to institutionId', async () => {
    const { guard, prisma, audit } = makeGuard();
    const { ctx, req } = makeCtx({ 'x-api-key': rawKey });
    const ok = await guard.canActivate(ctx);
    expect(ok).toBe(true);
    expect(req.user.institutionId).toBe('inst-1');
    expect(req.user.role).toBe(UserRole.INSTITUTION_ADMIN);
    expect(prisma.institutionApiKey.update).toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalled();
  });

  it('rejects missing x-api-key header with 401', async () => {
    const { guard } = makeGuard();
    const { ctx } = makeCtx({});
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects invalid x-api-key with 401', async () => {
    const { guard } = makeGuard({ record: null });
    const { ctx } = makeCtx({ 'x-api-key': 'cc_live_invalid' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects revoked API key with 401', async () => {
    const { guard } = makeGuard({
      record: {
        id: 'key-1',
        keyHash,
        revokedAt: new Date(),
        scopes: ['certificates:read'],
        institution: { approvalStatus: ApprovalStatus.APPROVED },
      },
    });
    const { ctx } = makeCtx({ 'x-api-key': rawKey });
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects API key when institution is not APPROVED', async () => {
    const { guard } = makeGuard({
      record: {
        id: 'key-1',
        keyHash,
        revokedAt: null,
        scopes: ['certificates:read'],
        institution: { approvalStatus: ApprovalStatus.SUSPENDED },
      },
    });
    const { ctx } = makeCtx({ 'x-api-key': rawKey });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('rejects API key with insufficient scopes (403)', async () => {
    const { guard } = makeGuard({ requiredScopes: ['certificates:issue'] });
    const { prisma } = makeGuard({
      record: {
        id: 'key-1',
        keyHash,
        revokedAt: null,
        scopes: ['certificates:read'],
        rateLimitPerMin: 60,
        institution: { approvalStatus: ApprovalStatus.APPROVED },
      },
      requiredScopes: ['certificates:issue'],
    });
    const g2 = new ApiKeyGuard(
      prisma,
      { getAllAndOverride: () => ['certificates:issue'] } as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
    );
    const { ctx } = makeCtx({ 'x-api-key': rawKey });
    await expect(g2.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('enforces per-key rate limiting (429)', async () => {
    const { guard } = makeGuard();
    const c1 = makeCtx({ 'x-api-key': rawKey });
    const c2 = makeCtx({ 'x-api-key': rawKey });
    const c3 = makeCtx({ 'x-api-key': rawKey });
    expect(await guard.canActivate(c1.ctx)).toBe(true);
    expect(await guard.canActivate(c2.ctx)).toBe(true);
    await expect(guard.canActivate(c3.ctx)).rejects.toThrow(HttpException);
  });
});
