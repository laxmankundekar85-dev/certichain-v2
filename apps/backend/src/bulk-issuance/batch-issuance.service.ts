import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  BatchItemStatus,
  BatchStatus,
  Prisma,
  TemplateStatus,
  UserRole,
} from '@prisma/client';
import { AuthUser, SchemaFieldDefinition } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { IssuersService } from '../issuers/issuers.service';
import { BatchValidationService } from './batch-validation.service';
import { BatchWorkerService } from './batch-worker.service';
import { BatchReportService } from './batch-report.service';
import {
  CreateBatchDto,
  ListBatchesQueryDto,
  UpdateBatchItemDto,
} from './dto/bulk-issuance.dto';

@Injectable()
export class BatchIssuanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly issuersService: IssuersService,
    private readonly validation: BatchValidationService,
    private readonly worker: BatchWorkerService,
    private readonly reportService: BatchReportService,
  ) {}

  async getStats(user: AuthUser) {
    const where: Prisma.CredentialBatchWhereInput =
      user.role === UserRole.SUPER_ADMIN
        ? {}
        : user.role === UserRole.AUTHORIZED_ISSUER && user.issuerId
          ? { institutionId: user.institutionId, issuerId: user.issuerId }
          : { institutionId: user.institutionId };

    const batches = await this.prisma.credentialBatch.findMany({
      where,
      select: {
        status: true,
        totalRecords: true,
        successCount: true,
        failedCount: true,
        processedRecords: true,
        startedAt: true,
        completedAt: true,
      },
    });

    let totalCredentials = 0;
    let successfulCredentials = 0;
    let failedCredentials = 0;
    let completedBatches = 0;
    let partiallyCompletedBatches = 0;
    let processingBatches = 0;
    let durationSumMs = 0;
    let durationCount = 0;

    for (const b of batches) {
      totalCredentials += b.totalRecords;
      successfulCredentials += b.successCount;
      failedCredentials += b.failedCount;
      if (b.status === BatchStatus.COMPLETED) completedBatches++;
      if (b.status === BatchStatus.PARTIALLY_COMPLETED) partiallyCompletedBatches++;
      if (b.status === BatchStatus.PROCESSING) processingBatches++;
      if (b.startedAt && b.completedAt) {
        durationSumMs += b.completedAt.getTime() - b.startedAt.getTime();
        durationCount++;
      }
    }

    return {
      totalBatches: batches.length,
      totalCredentials,
      successfulCredentials,
      failedCredentials,
      pendingCredentials: Math.max(0, totalCredentials - successfulCredentials - failedCredentials),
      processingBatches,
      completedBatches,
      partiallyCompletedBatches,
      averageProcessingMs: durationCount > 0 ? Math.round(durationSumMs / durationCount) : 0,
    };
  }

  async listBatches(query: ListBatchesQueryDto, user: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: Prisma.CredentialBatchWhereInput = {};

    if (user.role === UserRole.INSTITUTION_ADMIN) {
      where.institutionId = user.institutionId;
    } else if (user.role === UserRole.AUTHORIZED_ISSUER) {
      where.institutionId = user.institutionId;
      where.issuerId = user.issuerId;
    }

    if (query.status) where.status = query.status;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { batchCode: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.credentialBatch.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          institution: { select: { id: true, name: true } },
          issuer: { select: { id: true, officialName: true, officialEmail: true } },
          credentialType: { select: { id: true, code: true, name: true } },
          templateVersion: {
            select: { id: true, version: true, layout: true, template: { select: { name: true } } },
          },
        },
      }),
      this.prisma.credentialBatch.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async createBatch(dto: CreateBatchDto, user: AuthUser) {
    if (!user.institutionId) {
      throw new ForbiddenException('Institution association required');
    }

    const [institution, credType, template] = await Promise.all([
      this.prisma.institution.findUnique({ where: { id: user.institutionId } }),
      this.prisma.credentialTypeDefinition.findUnique({ where: { id: dto.credentialTypeId } }),
      this.prisma.credentialTemplate.findUnique({
        where: { id: dto.templateId },
        include: { versions: { where: { isPublished: true }, orderBy: { version: 'desc' }, take: 1 } },
      }),
    ]);

    if (!institution || institution.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new ForbiddenException('Institution must be approved to create issuance batches');
    }
    if (!credType || !credType.isActive) {
      throw new NotFoundException('Active credential type not found');
    }
    if (credType.institutionId && credType.institutionId !== institution.id) {
      throw new ForbiddenException('Cannot use another institution credential type');
    }
    if (!template || (template.institutionId && template.institutionId !== institution.id)) {
      throw new NotFoundException('Credential template not found');
    }
    if (template.status !== TemplateStatus.PUBLISHED || template.versions.length === 0) {
      throw new BadRequestException('Only published template versions can be used for bulk issuance');
    }

    const issuerId = await this.issuersService.assertCanIssueCredentialType(user, credType.id);

    let schemaVersionId: string | null = null;
    const effectiveSchemaId = dto.schemaId ?? template.schemaId;
    if (effectiveSchemaId) {
      const schema = await this.prisma.credentialSchema.findUnique({
        where: { id: effectiveSchemaId },
        include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
      });
      if (schema && schema.versions[0]) {
        schemaVersionId = schema.versions[0].id;
      }
    }

    const batchCode = `BATCH-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

    const batch = await this.prisma.credentialBatch.create({
      data: {
        batchCode,
        institutionId: institution.id,
        createdByUserId: user.id,
        issuerId: issuerId ?? null,
        name: dto.name,
        credentialTypeId: credType.id,
        templateVersionId: template.versions[0].id,
        schemaVersionId,
        status: BatchStatus.UPLOADED,
      },
      include: {
        credentialType: { select: { id: true, code: true, name: true } },
        templateVersion: {
          select: { id: true, version: true, layout: true, template: { select: { name: true } } },
        },
      },
    });

    await this.notifications.send({
      recipientEmail: institution.officialEmail,
      subject: `Batch ${batchCode} Created`,
      message: `Bulk issuance batch "${dto.name}" created.`,
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'BATCH_CREATED',
      entityType: 'CredentialBatch',
      entityId: batch.id,
      metadata: { batchCode, credentialTypeId: credType.id },
    });

    return batch;
  }

  async uploadFile(batchId: string, file: Express.Multer.File, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    const parsed = await this.validation.parseSpreadsheet(file);
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `batches/${batch.id}/${Date.now()}-${safeName}`;
    await this.storage.saveFile(storageKey, file.buffer, file.mimetype || 'text/csv');

    const schemaFields = await this.loadSchemaFields(batch.schemaVersionId);

    const updated = await this.prisma.credentialBatch.update({
      where: { id: batch.id },
      data: {
        originalFileName: safeName,
        uploadStorageKey: storageKey,
        fileFormat: parsed.format,
        totalRecords: parsed.rows.length,
        status: BatchStatus.UPLOADED,
      },
    });

    return {
      batch: updated,
      headers: parsed.headers,
      sampleRows: parsed.rows.slice(0, 5),
      totalRows: parsed.rows.length,
      schemaFields,
    };
  }

  async validateBatch(batchId: string, columnMapping: Record<string, string>, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    if (!batch.uploadStorageKey || !batch.fileFormat) {
      throw new BadRequestException('Upload a CSV or XLSX file before validating');
    }

    await this.prisma.credentialBatch.update({
      where: { id: batch.id },
      data: { status: BatchStatus.VALIDATING },
    });

    const fileBuffer = await this.storage.getFile(batch.uploadStorageKey);
    const parsed = await this.validation.parseSpreadsheet({
      originalname: batch.originalFileName || `upload.${batch.fileFormat}`,
      mimetype:
        batch.fileFormat === 'csv'
          ? 'text/csv'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: fileBuffer.length,
      buffer: fileBuffer,
    } as Express.Multer.File);

    const schemaFields = await this.loadSchemaFields(batch.schemaVersionId);
    const summary = await this.validation.validateAndPersistRows(
      batch.id,
      batch.institutionId,
      parsed.rows,
      columnMapping,
      schemaFields,
    );

    await this.notifications.send({
      recipientEmail: user.email,
      subject: `Batch ${batch.batchCode} Validation Completed`,
      message: `Validated ${summary.totalRecords} rows: ${summary.validRecords} valid, ${summary.invalidRecords} invalid.`,
    });

    return this.getPreview(batch.id, user);
  }

  async getPreview(batchId: string, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    const items = await this.prisma.credentialBatchItem.findMany({
      where: { batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
    });
    return { batch, items };
  }

  async updateBatchItem(batchId: string, itemId: string, dto: UpdateBatchItemDto, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    if (batch.status === BatchStatus.PROCESSING || batch.status === BatchStatus.COMPLETED) {
      throw new BadRequestException('Cannot edit rows after batch processing has started');
    }

    const item = await this.prisma.credentialBatchItem.findUnique({ where: { id: itemId } });
    if (!item || item.batchId !== batch.id) {
      throw new NotFoundException('Batch item not found');
    }

    const schemaFields = await this.loadSchemaFields(batch.schemaVersionId);
    const nextStudentNumber = dto.studentNumber ?? item.studentNumber;
    const nextStudentName = dto.studentName ?? item.studentName;
    const nextStudentEmail = dto.studentEmail ?? item.studentEmail;
    const nextCourseName = dto.courseName ?? item.courseName;
    const nextGrade = dto.grade !== undefined ? dto.grade : item.grade;
    const nextIssueDateStr =
      dto.issueDate ?? (item.issueDate ? item.issueDate.toISOString().split('T')[0] : undefined);
    const nextExpiresAtStr =
      dto.expiresAt ?? (item.expiresAt ? item.expiresAt.toISOString().split('T')[0] : undefined);
    const nextCustomFields =
      dto.customFields ?? ((item.customFields as Record<string, unknown>) ?? {});

    const validated = this.validation.validateSingleItemFields(
      {
        studentNumber: nextStudentNumber,
        studentName: nextStudentName,
        studentEmail: nextStudentEmail,
        courseName: nextCourseName,
        grade: nextGrade,
        issueDate: nextIssueDateStr,
        expiresAt: nextExpiresAtStr,
        customFields: nextCustomFields,
      },
      schemaFields,
    );

    const isValid = validated.errors.length === 0;
    const updatedItem = await this.prisma.credentialBatchItem.update({
      where: { id: item.id },
      data: {
        studentNumber: nextStudentNumber,
        studentName: nextStudentName,
        studentEmail: nextStudentEmail.toLowerCase(),
        courseName: nextCourseName,
        grade: nextGrade,
        issueDate: validated.parsedIssueDate ?? null,
        expiresAt: validated.parsedExpiresAt ?? null,
        customFields: validated.customFields as Prisma.InputJsonValue,
        validationErrors: isValid ? Prisma.JsonNull : (validated.errors as Prisma.InputJsonValue),
        status: isValid ? BatchItemStatus.VALIDATED : BatchItemStatus.INVALID,
      },
    });

    const [validRecords, invalidRecords] = await Promise.all([
      this.prisma.credentialBatchItem.count({
        where: { batchId: batch.id, status: BatchItemStatus.VALIDATED },
      }),
      this.prisma.credentialBatchItem.count({
        where: { batchId: batch.id, status: BatchItemStatus.INVALID },
      }),
    ]);

    await this.prisma.credentialBatch.update({
      where: { id: batch.id },
      data: { validRecords, invalidRecords },
    });

    return updatedItem;
  }

  async confirmBatch(batchId: string, confirmed: boolean, user: AuthUser) {
    if (!confirmed) {
      throw new BadRequestException('Explicit confirmation is required to start batch processing');
    }
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    if (batch.status !== BatchStatus.VALIDATED) {
      throw new BadRequestException(`Batch must be VALIDATED before confirmation (current: ${batch.status})`);
    }
    if (batch.validRecords === 0) {
      throw new BadRequestException('Batch has 0 valid records to process');
    }

    const attemptCount = await this.prisma.batchProcessingAttempt.count({
      where: { batchId: batch.id },
    });

    const attempt = await this.prisma.$transaction(async tx => {
      await tx.credentialBatch.update({
        where: { id: batch.id },
        data: { status: BatchStatus.PROCESSING, startedAt: new Date() },
      });
      return tx.batchProcessingAttempt.create({
        data: {
          batchId: batch.id,
          attemptNumber: attemptCount + 1,
          status: 'PROCESSING',
        },
      });
    });

    await this.worker.enqueueBatch({
      batchId: batch.id,
      attemptId: attempt.id,
      actorUserId: user.id,
    });

    await this.notifications.send({
      recipientEmail: user.email,
      subject: `Batch ${batch.batchCode} Processing Started`,
      message: `Processing ${batch.validRecords} valid credentials in the background.`,
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'BATCH_CONFIRMED',
      entityType: 'CredentialBatch',
      entityId: batch.id,
      metadata: { validRecords: batch.validRecords, attemptId: attempt.id },
    });

    return { batchId: batch.id, status: BatchStatus.PROCESSING, attemptId: attempt.id };
  }

  async getBatchDetail(batchId: string, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    const [items, attempts] = await Promise.all([
      this.prisma.credentialBatchItem.findMany({
        where: { batchId: batch.id },
        orderBy: { rowNumber: 'asc' },
      }),
      this.prisma.batchProcessingAttempt.findMany({
        where: { batchId: batch.id },
        orderBy: { attemptNumber: 'desc' },
      }),
    ]);
    return { batch, items, attempts };
  }

  async getBatchProgress(batchId: string, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    return {
      id: batch.id,
      batchCode: batch.batchCode,
      status: batch.status,
      totalRecords: batch.totalRecords,
      validRecords: batch.validRecords,
      invalidRecords: batch.invalidRecords,
      processedRecords: batch.processedRecords,
      successCount: batch.successCount,
      failedCount: batch.failedCount,
      startedAt: batch.startedAt,
      completedAt: batch.completedAt,
    };
  }

  async generateReport(batchId: string, format: 'csv' | 'xlsx', user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    const items = await this.prisma.credentialBatchItem.findMany({
      where: { batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
    });
    return this.reportService.generateReportBuffer(batch.batchCode, items, format);
  }

  async retryFailedItems(batchId: string, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    const failedItems = await this.prisma.credentialBatchItem.findMany({
      where: { batchId: batch.id, status: BatchItemStatus.FAILED },
    });
    if (failedItems.length === 0) {
      throw new BadRequestException('No failed items available to retry');
    }

    const attemptCount = await this.prisma.batchProcessingAttempt.count({
      where: { batchId: batch.id },
    });

    const attempt = await this.prisma.$transaction(async tx => {
      await tx.credentialBatchItem.updateMany({
        where: { batchId: batch.id, status: BatchItemStatus.FAILED },
        data: { status: BatchItemStatus.VALIDATED, retryCount: { increment: 1 } },
      });
      await tx.credentialBatch.update({
        where: { id: batch.id },
        data: { status: BatchStatus.PROCESSING },
      });
      return tx.batchProcessingAttempt.create({
        data: {
          batchId: batch.id,
          attemptNumber: attemptCount + 1,
          status: 'RETRYING',
        },
      });
    });

    await this.worker.enqueueBatch({
      batchId: batch.id,
      attemptId: attempt.id,
      actorUserId: user.id,
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'BATCH_RETRY_STARTED',
      entityType: 'CredentialBatch',
      entityId: batch.id,
      metadata: { retriedItems: failedItems.length },
    });

    return { batchId: batch.id, retriedCount: failedItems.length, attemptId: attempt.id };
  }

  async cancelBatch(batchId: string, user: AuthUser) {
    const batch = await this.findAndAssertBatchAccess(batchId, user);
    if (batch.status === BatchStatus.COMPLETED || batch.status === BatchStatus.CANCELLED) {
      throw new BadRequestException(`Batch in ${batch.status} state cannot be cancelled`);
    }

    await this.prisma.$transaction([
      this.prisma.credentialBatchItem.updateMany({
        where: {
          batchId: batch.id,
          status: { in: [BatchItemStatus.PENDING, BatchItemStatus.VALIDATED, BatchItemStatus.INVALID] },
        },
        data: { status: BatchItemStatus.CANCELLED },
      }),
      this.prisma.credentialBatch.update({
        where: { id: batch.id },
        data: { status: BatchStatus.CANCELLED, cancelledAt: new Date() },
      }),
    ]);

    await this.audit.log({
      actorUserId: user.id,
      action: 'BATCH_CANCELLED',
      entityType: 'CredentialBatch',
      entityId: batch.id,
    });

    return { batchId: batch.id, status: BatchStatus.CANCELLED };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async loadSchemaFields(schemaVersionId: string | null): Promise<SchemaFieldDefinition[]> {
    if (!schemaVersionId) return [];
    const sv = await this.prisma.credentialSchemaVersion.findUnique({
      where: { id: schemaVersionId },
    });
    return sv ? (sv.fields as unknown as SchemaFieldDefinition[]) : [];
  }

  private async findAndAssertBatchAccess(batchId: string, user: AuthUser) {
    const batch = await this.prisma.credentialBatch.findUnique({
      where: { id: batchId },
      include: {
        institution: { select: { id: true, name: true } },
        issuer: { select: { id: true, officialName: true, officialEmail: true } },
        credentialType: { select: { id: true, code: true, name: true } },
        templateVersion: {
          select: { id: true, version: true, layout: true, template: { select: { name: true } } },
        },
      },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    if (user.role === UserRole.SUPER_ADMIN) return batch;
    if (user.role === UserRole.INSTITUTION_ADMIN && batch.institutionId === user.institutionId) {
      return batch;
    }
    if (
      user.role === UserRole.AUTHORIZED_ISSUER &&
      batch.institutionId === user.institutionId &&
      batch.issuerId === user.issuerId
    ) {
      return batch;
    }
    throw new ForbiddenException('Access denied to this batch');
  }
}

