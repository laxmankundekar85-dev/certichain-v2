import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BatchItemStatus,
  BatchStatus,
  BlockchainContractVersion,
  CertificateStatus,
  CertificateType,
  Prisma,
  StorageProvider,
  TxStatus,
  UserRole,
} from '@prisma/client';
import * as argon2 from 'argon2';
import * as Bull from 'bull';
import Redis from 'ioredis';
import { randomBytes } from 'crypto';
import { SchemaFieldDefinition } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PdfService } from '../certificates/pdf/pdf.service';
import { QrService } from '../certificates/qr/qr.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { generateCertificateId } from '../common/utils/idgen.util';

export interface BatchJobPayload {
  batchId: string;
  attemptId: string;
  actorUserId: string;
}

@Injectable()
export class BatchWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BatchWorkerService.name);
  private queue?: Bull.Queue<BatchJobPayload>;
  private usingBull = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly blockchain: BlockchainService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly pdfService: PdfService,
    private readonly qrService: QrService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.get<string>('NODE_ENV') === 'test') {
      return;
    }

    const redisUrl = this.config.get<string>('REDIS_URL');
    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = this.config.get<number>('REDIS_PORT', 6379);
    const password = this.config.get<string>('REDIS_PASSWORD');

    const probe = redisUrl
      ? new Redis(redisUrl, {
          lazyConnect: true,
          connectTimeout: 400,
          maxRetriesPerRequest: 0,
          retryStrategy: () => null,
        })
      : new Redis({
          host,
          port,
          password: password || undefined,
          lazyConnect: true,
          connectTimeout: 400,
          maxRetriesPerRequest: 0,
          retryStrategy: () => null,
        });

    probe.on('error', () => undefined);

    try {
      await probe.connect();
      await probe.ping();
      probe.disconnect(false);

      const bullOpts: Bull.QueueOptions = redisUrl
        ? { redis: redisUrl }
        : { redis: { host, port, password: password || undefined } };

      this.queue = new Bull<BatchJobPayload>('bulk-credential-issuance', {
        ...bullOpts,
        defaultJobOptions: {
          attempts: 2,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: 50,
          removeOnFail: 100,
        },
      });

      this.queue.process(async job => {
        await this.processBatch(job.data);
      });

      this.usingBull = true;
      this.logger.log('BullMQ bulk-credential-issuance queue connected to Redis');
    } catch {
      probe.disconnect(false);
      this.usingBull = false;
      this.logger.warn(
        'Redis unavailable — using controlled in-process async queue fallback for bulk issuance',
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.queue) {
      await this.queue.close();
    }
  }

  async enqueueBatch(payload: BatchJobPayload): Promise<void> {
    if (this.usingBull && this.queue) {
      await this.queue.add(payload, { jobId: `batch:${payload.batchId}:${payload.attemptId}` });
      return;
    }

    setImmediate(() => {
      void this.processBatch(payload).catch(err =>
        this.logger.error(`In-process batch ${payload.batchId} failed: ${(err as Error).message}`),
      );
    });
  }

  async processBatch(payload: BatchJobPayload): Promise<void> {
    const batch = await this.prisma.credentialBatch.findUnique({
      where: { id: payload.batchId },
      include: {
        institution: true,
        credentialType: true,
        templateVersion: true,
      },
    });
    if (!batch) return;

    if (batch.status === BatchStatus.CANCELLED) {
      await this.prisma.batchProcessingAttempt.update({
        where: { id: payload.attemptId },
        data: { status: 'CANCELLED', finishedAt: new Date() },
      });
      return;
    }

    const items = await this.prisma.credentialBatchItem.findMany({
      where: {
        batchId: batch.id,
        status: { in: [BatchItemStatus.VALIDATED, BatchItemStatus.FAILED] },
      },
      orderBy: { rowNumber: 'asc' },
    });

    const concurrency = Math.max(1, Math.min(5, this.config.get<number>('BULK_CONCURRENCY', 2)));
    let successDelta = 0;
    let failedDelta = 0;

    for (let i = 0; i < items.length; i += concurrency) {
      const latestBatch = await this.prisma.credentialBatch.findUnique({
        where: { id: batch.id },
        select: { status: true },
      });
      if (latestBatch?.status === BatchStatus.CANCELLED) {
        break;
      }

      const chunk = items.slice(i, i + concurrency);
      const results = await Promise.all(
        chunk.map(item => this.processSingleItem(batch, item.id)),
      );

      for (const ok of results) {
        if (ok) successDelta++;
        else failedDelta++;
      }

      await this.refreshBatchCounters(batch.id);
    }

    const refreshed = await this.refreshBatchCounters(batch.id);
    const finalStatus =
      refreshed.status === BatchStatus.CANCELLED
        ? BatchStatus.CANCELLED
        : refreshed.failedCount === 0 && refreshed.successCount > 0
          ? BatchStatus.COMPLETED
          : refreshed.successCount > 0 && refreshed.failedCount > 0
            ? BatchStatus.PARTIALLY_COMPLETED
            : BatchStatus.FAILED;

    await this.prisma.$transaction([
      this.prisma.credentialBatch.update({
        where: { id: batch.id },
        data: { status: finalStatus, completedAt: new Date() },
      }),
      this.prisma.batchProcessingAttempt.update({
        where: { id: payload.attemptId },
        data: {
          status: finalStatus,
          finishedAt: new Date(),
          processedCount: successDelta + failedDelta,
          successCount: successDelta,
          failedCount: failedDelta,
        },
      }),
    ]);

    await this.notifications.send({
      recipientEmail: batch.institution.officialEmail,
      subject: `Bulk Batch ${batch.batchCode}: ${finalStatus}`,
      message: `Processed ${successDelta + failedDelta} records (${successDelta} succeeded, ${failedDelta} failed).`,
      metadata: { batchId: batch.id, finalStatus },
    });

    await this.audit.log({
      actorUserId: payload.actorUserId,
      action: `BATCH_${finalStatus}`,
      entityType: 'CredentialBatch',
      entityId: batch.id,
      metadata: { batchCode: batch.batchCode, successDelta, failedDelta },
    });
  }

  private mapLegacyEnum(code: string): CertificateType {
    if (code === 'DEGREE') return CertificateType.DEGREE;
    if (code === 'DIPLOMA') return CertificateType.DIPLOMA;
    if (code === 'COURSE_COMPLETION') return CertificateType.COURSE_COMPLETION;
    return CertificateType.ACHIEVEMENT;
  }

  async processSingleItem(
    batch: {
      id: string;
      institutionId: string;
      issuerId: string | null;
      schemaVersionId: string | null;
      institution: { id: string; name: string; officialEmail: string; walletAddress: string | null };
      credentialType: { id: string; code: string; name: string };
      templateVersion: {
        id: string;
        layout: 'LANDSCAPE' | 'PORTRAIT';
        primaryColor: string;
        accentColor: string;
        logoKey: string | null;
        signatureKey: string | null;
        footerText: string | null;
        dynamicFields: Prisma.JsonValue;
      };
    },
    itemId: string,
  ): Promise<boolean> {
    const item = await this.prisma.credentialBatchItem.findUnique({ where: { id: itemId } });
    if (!item || item.status === BatchItemStatus.COMPLETED || item.status === BatchItemStatus.CANCELLED) {
      return true;
    }

    try {
      // Idempotency: check if a certificate was already created for this batch item or idempotencyKey
      let cert = item.certificateDbId
        ? await this.prisma.certificate.findUnique({ where: { id: item.certificateDbId } })
        : await this.prisma.certificate.findFirst({ where: { batchItemId: item.id } });

      if (cert && cert.status === CertificateStatus.ACTIVE) {
        await this.prisma.credentialBatchItem.update({
          where: { id: item.id },
          data: {
            status: BatchItemStatus.COMPLETED,
            certificateDbId: cert.id,
            certificateId: cert.certificateId,
          },
        });
        return true;
      }

      if (!cert) {
        await this.prisma.credentialBatchItem.update({
          where: { id: item.id },
          data: { status: BatchItemStatus.PDF_GENERATING, errorMessage: null },
        });

        const student = await this.findOrCreateStudent(
          batch.institutionId,
          item.studentNumber,
          item.studentName,
          item.studentEmail,
        );

        const certificateId = generateCertificateId(batch.institution.name);
        const verificationUrl = this.qrService.getVerificationUrl(certificateId);
        const qrBuffer = await this.qrService.generateQrBuffer(certificateId);

        let logoBuffer: Buffer | undefined;
        let signatureBuffer: Buffer | undefined;
        if (batch.templateVersion.logoKey) {
          try {
            logoBuffer = await this.storage.getFile(batch.templateVersion.logoKey);
          } catch {
            logoBuffer = undefined;
          }
        }
        if (batch.templateVersion.signatureKey) {
          try {
            signatureBuffer = await this.storage.getFile(batch.templateVersion.signatureKey);
          } catch {
            signatureBuffer = undefined;
          }
        }

        const issueDate = item.issueDate ?? new Date();
        const schemaDefs =
          (batch.templateVersion.dynamicFields as unknown as SchemaFieldDefinition[]) ?? [];
        const customFieldObj = (item.customFields as Record<string, unknown>) ?? {};
        const dynamicFields = schemaDefs
          .filter(f => customFieldObj[f.key] !== undefined && customFieldObj[f.key] !== '')
          .map(f => ({ label: f.label, value: String(customFieldObj[f.key]) }));

        const pdfBuffer = await this.pdfService.generateTemplatedPdf({
          certificateId,
          studentName: item.studentName,
          studentNumber: item.studentNumber,
          institutionName: batch.institution.name,
          institutionEmail: batch.institution.officialEmail,
          certificateType: batch.credentialType.name,
          courseName: item.courseName,
          grade: item.grade ?? undefined,
          issueDate,
          expiresAt: item.expiresAt ?? undefined,
          qrBuffer,
          verificationUrl,
          layout: batch.templateVersion.layout,
          primaryColor: batch.templateVersion.primaryColor,
          accentColor: batch.templateVersion.accentColor,
          footerText: batch.templateVersion.footerText ?? undefined,
          logoBuffer,
          signatureBuffer,
          dynamicFields,
        });

        await this.prisma.credentialBatchItem.update({
          where: { id: item.id },
          data: { status: BatchItemStatus.HASHING },
        });
        const certificateHash = computeSha256Hex(pdfBuffer);

        await this.prisma.credentialBatchItem.update({
          where: { id: item.id },
          data: { status: BatchItemStatus.STORAGE_PENDING },
        });
        const pdfStorageKey = `pdfs/${certificateId}.pdf`;
        const qrStorageKey = `qr/${certificateId}.png`;
        await this.storage.saveFile(qrStorageKey, qrBuffer, 'image/png');
        await this.storage.saveFile(pdfStorageKey, pdfBuffer, 'application/pdf');

        const storageProvider =
          this.storage.getActiveProvider() === 's3' ? StorageProvider.S3 : StorageProvider.LOCAL;
        const useV3 = Boolean(this.blockchainV3?.isV3Configured());

        cert = await this.prisma.certificate.create({
          data: {
            certificateId,
            studentId: student.id,
            institutionId: batch.institutionId,
            certificateType: this.mapLegacyEnum(batch.credentialType.code),
            courseName: item.courseName,
            grade: item.grade,
            issueDate,
            expiresAt: item.expiresAt,
            certificateHash,
            storageKey: pdfStorageKey,
            storageProvider,
            qrCodeUrl: qrStorageKey,
            status: CertificateStatus.PENDING,
            credentialTypeId: batch.credentialType.id,
            templateVersionId: batch.templateVersion.id,
            schemaVersionId: batch.schemaVersionId,
            issuedByIssuerId: batch.issuerId,
            batchItemId: item.id,
            contractVersion: useV3 ? BlockchainContractVersion.V3 : BlockchainContractVersion.V2,
            customFields: (item.customFields ?? {}) as Prisma.InputJsonValue,
          },
        });

        await this.prisma.certificateTransaction.create({
          data: {
            certificateId: cert.id,
            txStatus: TxStatus.PENDING,
            idempotencyKey: item.idempotencyKey,
            network: this.blockchain.getNetworkName(),
            contractAddress:
              useV3 && this.blockchainV3
                ? this.blockchainV3.getV3Address()
                : this.blockchain.getContractAddress(),
          },
        });
      }

      // Blockchain submission with on-chain reconciliation check before submitting
      await this.prisma.credentialBatchItem.update({
        where: { id: item.id },
        data: {
          status: BatchItemStatus.BLOCKCHAIN_PENDING,
          certificateDbId: cert.id,
          certificateId: cert.certificateId,
        },
      });

      const existingTx = await this.prisma.certificateTransaction.findFirst({
        where: { idempotencyKey: item.idempotencyKey },
      });

      let txHash = existingTx?.txHash ?? null;
      let blockNumber: bigint | null = existingTx?.blockNumber ?? null;

      if (cert.contractVersion === BlockchainContractVersion.V3 && this.blockchainV3?.isV3Configured()) {
        const onChainV3 = await this.blockchainV3.getCredentialSafe(cert.certificateId);
        if (!onChainV3) {
          const receipt = await this.blockchainV3.issueCredential(
            cert.certificateId,
            cert.certificateHash,
            batch.institutionId,
            cert.expiresAt ? Math.floor(cert.expiresAt.getTime() / 1000) : 0,
            undefined,
            async submittedHash => {
              if (existingTx) {
                await this.prisma.certificateTransaction.update({
                  where: { id: existingTx.id },
                  data: { txStatus: TxStatus.SUBMITTED, txHash: submittedHash },
                });
              }
            },
          );
          txHash = receipt.txHash;
          blockNumber = BigInt(receipt.blockNumber);
        }
      } else if (this.blockchain.isConfigured()) {
        const onChain = await this.blockchain.getCertificate(cert.certificateId);
        if (!onChain) {
          const receipt = await this.blockchain.issueCertificate(
            cert.certificateId,
            cert.certificateHash,
            batch.institutionId,
            async submittedHash => {
              if (existingTx) {
                await this.prisma.certificateTransaction.update({
                  where: { id: existingTx.id },
                  data: { txStatus: TxStatus.SUBMITTED, txHash: submittedHash },
                });
              }
            },
          );
          txHash = receipt.txHash;
          blockNumber = BigInt(receipt.blockNumber);
        }
      }

      await this.prisma.credentialBatchItem.update({
        where: { id: item.id },
        data: { status: BatchItemStatus.CONFIRMING, txHash },
      });

      await this.prisma.$transaction([
        this.prisma.certificate.update({
          where: { id: cert.id },
          data: { status: CertificateStatus.ACTIVE },
        }),
        ...(existingTx
          ? [
              this.prisma.certificateTransaction.update({
                where: { id: existingTx.id },
                data: {
                  txStatus: TxStatus.CONFIRMED,
                  txHash,
                  blockNumber,
                  confirmedAt: new Date(),
                },
              }),
            ]
          : []),
        this.prisma.credentialStatusHistory.create({
          data: {
            certificateId: cert.id,
            institutionId: batch.institutionId,
            previousStatus: cert.status,
            newStatus: CertificateStatus.ACTIVE,
            reason: `Bulk batch ${batch.id} issuance confirmed`,
            txHash,
          },
        }),
        this.prisma.credentialBatchItem.update({
          where: { id: item.id },
          data: {
            status: BatchItemStatus.COMPLETED,
            certificateDbId: cert.id,
            certificateId: cert.certificateId,
            txHash,
            errorMessage: null,
          },
        }),
      ]);

      return true;
    } catch (err) {
      const msg = (err as Error).message;
      await this.prisma.credentialBatchItem.update({
        where: { id: item.id },
        data: {
          status: BatchItemStatus.FAILED,
          errorMessage: msg.slice(0, 500),
        },
      });
      return false;
    }
  }

  private async findOrCreateStudent(
    institutionId: string,
    studentNumber: string,
    studentName: string,
    studentEmail: string,
  ) {
    const existing = await this.prisma.student.findFirst({
      where: { institutionId, studentNumber },
    });
    if (existing) return existing;

    const email = studentEmail.toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      const passwordHash = await argon2.hash(randomBytes(12).toString('base64url'));
      user = await this.prisma.user.create({
        data: {
          name: studentName,
          email,
          passwordHash,
          role: UserRole.STUDENT,
          isActive: true,
        },
      });
    }

    const byUser = await this.prisma.student.findUnique({ where: { userId: user.id } });
    if (byUser) return byUser;

    return this.prisma.student.create({
      data: {
        userId: user.id,
        institutionId,
        studentNumber,
      },
    });
  }

  private async refreshBatchCounters(batchId: string) {
    const [batch, completedCount, failedCount] = await Promise.all([
      this.prisma.credentialBatch.findUniqueOrThrow({ where: { id: batchId } }),
      this.prisma.credentialBatchItem.count({
        where: { batchId, status: BatchItemStatus.COMPLETED },
      }),
      this.prisma.credentialBatchItem.count({
        where: { batchId, status: BatchItemStatus.FAILED },
      }),
    ]);

    return this.prisma.credentialBatch.update({
      where: { id: batchId },
      data: {
        successCount: completedCount,
        failedCount,
        processedRecords: completedCount + failedCount,
      },
    });
  }
}
