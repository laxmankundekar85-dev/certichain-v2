import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApprovalStatus, UserRole } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { computeSha256Hex } from '../../common/utils/sha256.util';

export const API_KEY_SCOPES_KEY = 'api_key_scopes';
export const ApiKeyScopes = (...scopes: string[]) => SetMetadata(API_KEY_SCOPES_KEY, scopes);

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly rateWindows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      user?: AuthUser;
      method?: string;
      url?: string;
    }>();

    const rawHeader = req.headers['x-api-key'];
    const rawKey = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!rawKey || !rawKey.trim()) {
      throw new UnauthorizedException('Missing x-api-key header');
    }

    const incomingHash = computeSha256Hex(Buffer.from(rawKey.trim(), 'utf-8'));
    const record = await this.prisma.institutionApiKey.findUnique({
      where: { keyHash: incomingHash },
      include: { institution: true },
    });

    if (!record) {
      throw new UnauthorizedException('Invalid API key');
    }

    // Constant-time hash comparison
    const a = Buffer.from(incomingHash, 'hex');
    const b = Buffer.from(record.keyHash, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid API key');
    }

    if (record.revokedAt) {
      throw new UnauthorizedException('API key has been revoked');
    }

    if (record.institution.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new ForbiddenException('Institution is not approved for API access');
    }

    // Scope check
    const requiredScopes =
      this.reflector.getAllAndOverride<string[]>(API_KEY_SCOPES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const grantedScopes = Array.isArray(record.scopes) ? (record.scopes as string[]) : [];
    for (const scope of requiredScopes) {
      if (!grantedScopes.includes(scope)) {
        throw new ForbiddenException(`API key missing required scope: ${scope}`);
      }
    }

    // Per-key sliding window rate limiting
    const now = Date.now();
    const bucket = this.rateWindows.get(record.id);
    if (!bucket || now > bucket.resetAt) {
      this.rateWindows.set(record.id, { count: 1, resetAt: now + 60_000 });
    } else {
      if (bucket.count >= record.rateLimitPerMin) {
        throw new HttpException('API key rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
      }
      bucket.count += 1;
    }

    // Attach institution-scoped synthetic user (prevents cross-institution IDOR)
    req.user = {
      id: record.createdByUserId,
      name: `ERP Key (${record.name})`,
      email: record.institution.officialEmail,
      role: UserRole.INSTITUTION_ADMIN,
      isActive: true,
      institutionId: record.institutionId,
    };

    await this.prisma.institutionApiKey
      .update({ where: { id: record.id }, data: { lastUsedAt: new Date() } })
      .catch(() => undefined);

    await this.audit
      .log({
        actorUserId: record.createdByUserId,
        action: 'ERP_API_KEY_USED',
        entityType: 'InstitutionApiKey',
        entityId: record.id,
        metadata: {
          institutionId: record.institutionId,
          method: req.method,
          url: req.url,
        },
      })
      .catch(() => undefined);

    return true;
  }
}
