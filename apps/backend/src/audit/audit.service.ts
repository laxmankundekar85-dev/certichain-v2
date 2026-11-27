import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { getRequestContext } from '../common/utils/request-context';

export interface CreateAuditLogInput {
  actorUserId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  correlationId?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Append-only audit log entry. Never throws to avoid blocking primary operations
   * if an auxiliary log fails, though errors are logged.
   */
  async log(input: CreateAuditLogInput): Promise<void> {
    const ctx = getRequestContext();
    try {
      await this.prisma.auditLog.create({
        data: {
          actorUserId: input.actorUserId ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
          ipAddress: input.ipAddress ?? ctx?.ipAddress ?? null,
          correlationId: input.correlationId ?? ctx?.correlationId ?? null,
        },
      });
    } catch (error) {
      this.logger.error('Failed to write audit log', error instanceof Error ? error.stack : error);
    }
  }

  async findAll(page = 1, limit = 20, action?: string) {
    const skip = (page - 1) * limit;
    const where: Prisma.AuditLogWhereInput = action ? { action } : {};

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findForInstitution(institutionId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;

    // Fetch users belonging to this institution (admin + students)
    const [adminMapping, students] = await Promise.all([
      this.prisma.institutionAdminMapping.findUnique({ where: { institutionId } }),
      this.prisma.student.findMany({ where: { institutionId }, select: { userId: true } }),
    ]);

    const actorIds = [
      ...(adminMapping ? [adminMapping.userId] : []),
      ...students.map(s => s.userId),
    ];

    const where: Prisma.AuditLogWhereInput = {
      OR: [
        { entityId: institutionId },
        ...(actorIds.length > 0 ? [{ actorUserId: { in: actorIds } }] : []),
      ],
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}

