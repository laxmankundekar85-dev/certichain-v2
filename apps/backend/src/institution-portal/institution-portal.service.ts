import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole, WorkflowApprovalStatus } from '@prisma/client';
import { createHmac, randomBytes } from 'crypto';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import {
  ApprovalDecision,
  CreateApiKeyDto,
  CreateApprovalRequestDto,
  CreateWebhookDto,
  ReviewApprovalDto,
  UpsertAcademicYearDto,
  UpsertDepartmentDto,
  UpsertProgramDto,
} from './dto/institution-portal.dto';

@Injectable()
export class InstitutionPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private requireInstitution(user: AuthUser): string {
    if (!user.institutionId) {
      throw new ForbiddenException('User is not associated with an institution');
    }
    return user.institutionId;
  }

  // ── Departments, Programs, Academic Years ─────────────────────────
  async listDepartments(user: AuthUser) {
    const institutionId = this.requireInstitution(user);
    return this.prisma.department.findMany({
      where: { institutionId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { programs: true } } },
    });
  }

  async createDepartment(user: AuthUser, dto: UpsertDepartmentDto) {
    const institutionId = this.requireInstitution(user);
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.department.findUnique({
      where: { institutionId_code: { institutionId, code } },
    });
    if (existing) throw new ConflictException(`Department code ${code} already exists`);

    const created = await this.prisma.department.create({
      data: {
        institutionId,
        name: dto.name.trim(),
        code,
        headName: dto.headName?.trim() || null,
        isActive: dto.isActive ?? true,
      },
    });
    await this.audit.log({
      actorUserId: user.id,
      action: 'DEPARTMENT_CREATED',
      entityType: 'Department',
      entityId: created.id,
      metadata: { code, name: created.name },
    });
    return created;
  }

  async updateDepartment(user: AuthUser, id: string, dto: Partial<UpsertDepartmentDto>) {
    const institutionId = this.requireInstitution(user);
    const dept = await this.prisma.department.findUnique({ where: { id } });
    if (!dept || dept.institutionId !== institutionId) {
      throw new NotFoundException('Department not found');
    }
    return this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.code !== undefined ? { code: dto.code.trim().toUpperCase() } : {}),
        ...(dto.headName !== undefined ? { headName: dto.headName.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async deleteDepartment(user: AuthUser, id: string) {
    const institutionId = this.requireInstitution(user);
    const dept = await this.prisma.department.findUnique({
      where: { id },
      include: { _count: { select: { programs: true } } },
    });
    if (!dept || dept.institutionId !== institutionId) {
      throw new NotFoundException('Department not found');
    }

    const referencedStudents = await this.prisma.student.count({
      where: {
        institutionId,
        OR: [{ department: dept.name }, { department: dept.code }],
      },
    });
    if (referencedStudents > 0 || dept._count.programs > 0) {
      throw new BadRequestException(
        'Cannot delete department referenced by existing students or programs; deactivate it instead.',
      );
    }

    await this.prisma.department.delete({ where: { id } });
    return { deleted: true };
  }

  async listPrograms(user: AuthUser) {
    const institutionId = this.requireInstitution(user);
    return this.prisma.academicProgram.findMany({
      where: { institutionId },
      orderBy: { name: 'asc' },
      include: { department: { select: { id: true, name: true, code: true } } },
    });
  }

  async createProgram(user: AuthUser, dto: UpsertProgramDto) {
    const institutionId = this.requireInstitution(user);
    const dept = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
    if (!dept || dept.institutionId !== institutionId) {
      throw new NotFoundException('Department not found in your institution');
    }
    const code = dto.code.trim().toUpperCase();
    return this.prisma.academicProgram.create({
      data: {
        institutionId,
        departmentId: dto.departmentId,
        name: dto.name.trim(),
        code,
        degreeLevel: dto.degreeLevel?.trim() || null,
        durationYears: dto.durationYears ?? null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateProgram(user: AuthUser, id: string, dto: Partial<UpsertProgramDto>) {
    const institutionId = this.requireInstitution(user);
    const prog = await this.prisma.academicProgram.findUnique({ where: { id } });
    if (!prog || prog.institutionId !== institutionId) {
      throw new NotFoundException('Program not found');
    }
    return this.prisma.academicProgram.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.degreeLevel !== undefined ? { degreeLevel: dto.degreeLevel.trim() || null } : {}),
        ...(dto.durationYears !== undefined ? { durationYears: dto.durationYears } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async listAcademicYears(user: AuthUser) {
    const institutionId = this.requireInstitution(user);
    return this.prisma.academicYear.findMany({
      where: { institutionId },
      orderBy: { startDate: 'desc' },
    });
  }

  async createAcademicYear(user: AuthUser, dto: UpsertAcademicYearDto) {
    const institutionId = this.requireInstitution(user);
    if (dto.isCurrent) {
      await this.prisma.academicYear.updateMany({
        where: { institutionId, isCurrent: true },
        data: { isCurrent: false },
      });
    }
    return this.prisma.academicYear.create({
      data: {
        institutionId,
        label: dto.label.trim(),
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        isCurrent: dto.isCurrent ?? false,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateAcademicYear(user: AuthUser, id: string, dto: Partial<UpsertAcademicYearDto>) {
    const institutionId = this.requireInstitution(user);
    const yr = await this.prisma.academicYear.findUnique({ where: { id } });
    if (!yr || yr.institutionId !== institutionId) {
      throw new NotFoundException('Academic year not found');
    }
    if (dto.isCurrent) {
      await this.prisma.academicYear.updateMany({
        where: { institutionId, isCurrent: true },
        data: { isCurrent: false },
      });
    }
    return this.prisma.academicYear.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
        ...(dto.isCurrent !== undefined ? { isCurrent: dto.isCurrent } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  // ── Multi-Level Certificate Approval Workflow ─────────────────────
  async listApprovals(user: AuthUser, status?: WorkflowApprovalStatus) {
    const institutionId = this.requireInstitution(user);
    return this.prisma.certificateApprovalRequest.findMany({
      where: { institutionId, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createApprovalRequest(user: AuthUser, dto: CreateApprovalRequestDto) {
    const institutionId = this.requireInstitution(user);
    const req = await this.prisma.certificateApprovalRequest.create({
      data: {
        institutionId,
        requestType: dto.requestType.toUpperCase(),
        targetId: dto.targetId ?? null,
        title: dto.title.trim(),
        payload: dto.payload as Prisma.InputJsonValue,
        requestedByUserId: user.id,
        status: WorkflowApprovalStatus.PENDING_COORDINATOR,
      },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'APPROVAL_REQUEST_CREATED',
      entityType: 'CertificateApprovalRequest',
      entityId: req.id,
      metadata: { title: req.title, requestType: req.requestType },
    });

    await this.notifications.notifyRole(
      'INSTITUTION_ADMIN',
      {
        title: 'New Issuance Approval Request',
        message: `${req.title} is awaiting coordinator/admin approval.`,
        category: 'INFO',
        link: '/institution/approvals',
        dedupeKey: `approval-created:${req.id}`,
      },
      institutionId,
    );

    return req;
  }

  async coordinatorReview(user: AuthUser, id: string, dto: ReviewApprovalDto) {
    const institutionId = this.requireInstitution(user);
    const req = await this.prisma.certificateApprovalRequest.findUnique({ where: { id } });
    if (!req || req.institutionId !== institutionId) {
      throw new NotFoundException('Approval request not found');
    }
    if (req.status !== WorkflowApprovalStatus.PENDING_COORDINATOR) {
      throw new BadRequestException('Request is not pending coordinator review');
    }
    const approved = dto.decision === ApprovalDecision.APPROVE;
    const updated = await this.prisma.certificateApprovalRequest.update({
      where: { id },
      data: {
        coordinatorUserId: user.id,
        coordinatorNotes: dto.notes?.trim() || null,
        coordinatorActionAt: new Date(),
        status: approved
          ? WorkflowApprovalStatus.PENDING_ADMIN
          : WorkflowApprovalStatus.REJECTED,
        rejectionReason: approved ? null : dto.notes?.trim() || 'Rejected by coordinator',
      },
    });
    await this.audit.log({
      actorUserId: user.id,
      action: approved ? 'APPROVAL_COORDINATOR_APPROVED' : 'APPROVAL_COORDINATOR_REJECTED',
      entityType: 'CertificateApprovalRequest',
      entityId: id,
    });
    return updated;
  }

  async adminReview(user: AuthUser, id: string, dto: ReviewApprovalDto) {
    if (user.role !== UserRole.INSTITUTION_ADMIN) {
      throw new ForbiddenException('Only Institution Admin can grant final issuance approval');
    }
    const institutionId = this.requireInstitution(user);
    const req = await this.prisma.certificateApprovalRequest.findUnique({ where: { id } });
    if (!req || req.institutionId !== institutionId) {
      throw new NotFoundException('Approval request not found');
    }
    if (
      req.status !== WorkflowApprovalStatus.PENDING_ADMIN &&
      req.status !== WorkflowApprovalStatus.PENDING_COORDINATOR
    ) {
      throw new BadRequestException('Request has already been finalized');
    }

    const approved = dto.decision === ApprovalDecision.APPROVE;
    const updated = await this.prisma.certificateApprovalRequest.update({
      where: { id },
      data: {
        adminUserId: user.id,
        adminNotes: dto.notes?.trim() || null,
        adminActionAt: new Date(),
        status: approved ? WorkflowApprovalStatus.APPROVED : WorkflowApprovalStatus.REJECTED,
        rejectionReason: approved ? null : dto.notes?.trim() || 'Rejected by institution admin',
      },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: approved ? 'APPROVAL_ADMIN_APPROVED' : 'APPROVAL_ADMIN_REJECTED',
      entityType: 'CertificateApprovalRequest',
      entityId: id,
    });

    await this.notifications.notifyUser({
      userId: req.requestedByUserId,
      title: `Approval Request ${approved ? 'Approved' : 'Rejected'}`,
      message: `Your request "${req.title}" was ${approved ? 'approved' : 'rejected'}.`,
      category: approved ? 'SUCCESS' : 'WARNING',
      link: '/institution/approvals',
      dedupeKey: `approval-final:${id}:${updated.status}`,
    });

    return updated;
  }

  // ── ERP & API Integration (Keys & Webhooks) ───────────────────────
  async listApiKeys(user: AuthUser) {
    const institutionId = this.requireInstitution(user);
    return this.prisma.institutionApiKey.findMany({
      where: { institutionId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        rateLimitPerMin: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
  }

  async createApiKey(user: AuthUser, dto: CreateApiKeyDto) {
    const institutionId = this.requireInstitution(user);
    const rawKey = `cc_live_${randomBytes(24).toString('base64url')}`;
    const keyPrefix = rawKey.slice(0, 14);
    const keyHash = computeSha256Hex(Buffer.from(rawKey, 'utf-8'));

    const record = await this.prisma.institutionApiKey.create({
      data: {
        institutionId,
        name: dto.name.trim(),
        keyPrefix,
        keyHash,
        scopes: dto.scopes ?? ['certificates:read', 'certificates:issue'],
        rateLimitPerMin: dto.rateLimitPerMin ?? 60,
        createdByUserId: user.id,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        rateLimitPerMin: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'API_KEY_CREATED',
      entityType: 'InstitutionApiKey',
      entityId: record.id,
      metadata: { name: record.name, keyPrefix },
    });

    // Return plaintext API key ONCE upon creation; never stored or returned again.
    return { ...record, apiKey: rawKey };
  }

  async revokeApiKey(user: AuthUser, id: string) {
    const institutionId = this.requireInstitution(user);
    const key = await this.prisma.institutionApiKey.findUnique({ where: { id } });
    if (!key || key.institutionId !== institutionId) {
      throw new NotFoundException('API key not found');
    }
    const updated = await this.prisma.institutionApiKey.update({
      where: { id },
      data: { revokedAt: new Date() },
      select: { id: true, revokedAt: true },
    });
    await this.audit.log({
      actorUserId: user.id,
      action: 'API_KEY_REVOKED',
      entityType: 'InstitutionApiKey',
      entityId: id,
    });
    return updated;
  }

  async listWebhooks(user: AuthUser) {
    const institutionId = this.requireInstitution(user);
    return this.prisma.institutionWebhook.findMany({
      where: { institutionId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        url: true,
        events: true,
        isActive: true,
        createdAt: true,
        deliveries: { orderBy: { deliveredAt: 'desc' }, take: 5 },
      },
    });
  }

  async createWebhook(user: AuthUser, dto: CreateWebhookDto) {
    const institutionId = this.requireInstitution(user);
    const secret = `whsec_${randomBytes(20).toString('hex')}`;
    const secretHash = computeSha256Hex(Buffer.from(secret, 'utf-8'));

    const webhook = await this.prisma.institutionWebhook.create({
      data: {
        institutionId,
        url: dto.url,
        secretHash,
        events: dto.events,
        isActive: true,
      },
      select: { id: true, url: true, events: true, isActive: true, createdAt: true },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'WEBHOOK_CREATED',
      entityType: 'InstitutionWebhook',
      entityId: webhook.id,
      metadata: { url: webhook.url },
    });

    return { ...webhook, signingSecret: secret };
  }

  async testWebhook(user: AuthUser, id: string) {
    const institutionId = this.requireInstitution(user);
    const webhook = await this.prisma.institutionWebhook.findUnique({ where: { id } });
    if (!webhook || webhook.institutionId !== institutionId) {
      throw new NotFoundException('Webhook not found');
    }

    const body = {
      event: 'webhook.test',
      institutionId,
      timestamp: new Date().toISOString(),
    };
    const signature = createHmac('sha256', webhook.secretHash)
      .update(JSON.stringify(body))
      .digest('hex');

    let statusCode: number | null = null;
    let success = false;
    let error: string | null = null;

    try {
      const res = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CertiChain-Signature': signature,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
      statusCode = res.status;
      success = res.ok;
    } catch (err) {
      error = err instanceof Error ? err.message : 'Delivery failed';
    }

    return this.prisma.webhookDeliveryLog.create({
      data: {
        webhookId: webhook.id,
        event: 'webhook.test',
        payload: body,
        statusCode,
        success,
        error,
      },
    });
  }

  async listWebhookDeliveries(user: AuthUser, id: string) {
    const institutionId = this.requireInstitution(user);
    const webhook = await this.prisma.institutionWebhook.findUnique({ where: { id } });
    if (!webhook || webhook.institutionId !== institutionId) {
      throw new NotFoundException('Webhook not found');
    }
    return this.prisma.webhookDeliveryLog.findMany({
      where: { webhookId: id },
      orderBy: { deliveredAt: 'desc' },
      take: 30,
    });
  }
}
