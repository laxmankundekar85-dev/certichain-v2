import {
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CertificateStatus,
  FraudAlertStatus,
  FraudSeverity,
  TxStatus,
  VerificationResult,
} from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { StorageService } from '../storage/storage.service';
import { CertificateIssuanceJobService } from '../jobs/certificate-issuance.service';

@Injectable()
export class SuperAdminPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
    private readonly blockchain: BlockchainService,
    private readonly storage: StorageService,
    private readonly issuanceJobs: CertificateIssuanceJobService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  // ── Rules-Based Risk & Fraud Detection Engine (Human-Review Only) ──
  async runFraudScan(actor: AuthUser) {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 3600 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 3600 * 1000);
    const createdAlerts: Array<{ id: string; category: string }> = [];

    const createIfNew = async (input: {
      category: string;
      severity: FraudSeverity;
      reason: string;
      institutionId?: string;
      relatedEntity?: string;
      metadata?: Record<string, unknown>;
    }) => {
      const existing = await this.prisma.fraudAlert.findFirst({
        where: {
          category: input.category,
          relatedEntity: input.relatedEntity ?? null,
          status: FraudAlertStatus.OPEN,
          detectedAt: { gte: oneDayAgo },
        },
      });
      if (existing) return;

      const alert = await this.prisma.fraudAlert.create({
        data: {
          category: input.category,
          severity: input.severity,
          reason: input.reason,
          institutionId: input.institutionId ?? null,
          relatedEntity: input.relatedEntity ?? null,
          metadata: (input.metadata ?? {}) as object,
          status: FraudAlertStatus.OPEN,
        },
      });
      createdAlerts.push({ id: alert.id, category: alert.category });
    };

    // Rule 1: High issuance volume (>15 certs in 1h per institution)
    const hourlyIssuance = await this.prisma.certificate.groupBy({
      by: ['institutionId'],
      where: { createdAt: { gte: oneHourAgo } },
      _count: { id: true },
    });
    for (const row of hourlyIssuance) {
      if (row._count.id > 15) {
        await createIfNew({
          category: 'HIGH_ISSUANCE_VOLUME',
          severity: FraudSeverity.MEDIUM,
          reason: `Institution issued ${row._count.id} credentials in the last hour (threshold: 15).`,
          institutionId: row.institutionId,
          relatedEntity: row.institutionId,
          metadata: { count: row._count.id, window: '1h' },
        });
      }
    }

    // Rule 2: Repeated failed blockchain transactions (>=3 in 24h)
    const failedTxCount = await this.prisma.certificateTransaction.count({
      where: { txStatus: TxStatus.FAILED, updatedAt: { gte: oneDayAgo } },
    });
    if (failedTxCount >= 3) {
      await createIfNew({
        category: 'REPEATED_FAILED_TRANSACTIONS',
        severity: FraudSeverity.HIGH,
        reason: `${failedTxCount} blockchain issuance transactions failed in the last 24 hours.`,
        relatedEntity: 'platform-tx-pipeline',
        metadata: { failedTxCount, window: '24h' },
      });
    }

    // Rule 3: Repeated suspicious/invalid verification requests (>=10 INVALID in 24h for same certificateId)
    const invalidVerifications = await this.prisma.verificationLog.groupBy({
      by: ['certificateId'],
      where: {
        verifiedAt: { gte: oneDayAgo },
        verificationResult: { in: [VerificationResult.INVALID, VerificationResult.REVOKED] },
      },
      _count: { _all: true },
    });
    for (const row of invalidVerifications) {
      const count = row._count._all;
      if (count >= 10) {
        await createIfNew({
          category: 'SUSPICIOUS_VERIFICATION_SPIKE',
          severity: FraudSeverity.HIGH,
          reason: `Certificate ${row.certificateId} received ${count} invalid/revoked verification attempts in 24h.`,
          relatedEntity: row.certificateId,
          metadata: { attempts: count, certificateId: row.certificateId },
        });
      }
    }

    // Rule 4: Duplicate credential attempts for same student + course
    const recentCerts = await this.prisma.certificate.findMany({
      where: { createdAt: { gte: oneDayAgo } },
      select: { studentId: true, courseName: true, institutionId: true },
    });
    const pairCounts = new Map<string, { count: number; institutionId: string }>();
    for (const c of recentCerts) {
      const k = `${c.studentId}:${c.courseName.toLowerCase()}`;
      const prev = pairCounts.get(k) ?? { count: 0, institutionId: c.institutionId };
      pairCounts.set(k, { count: prev.count + 1, institutionId: c.institutionId });
    }
    for (const [pair, info] of pairCounts.entries()) {
      if (info.count > 1) {
        await createIfNew({
          category: 'DUPLICATE_CREDENTIAL_ATTEMPT',
          severity: FraudSeverity.MEDIUM,
          reason: `Multiple (${info.count}) credential records created for the same student and course within 24h.`,
          institutionId: info.institutionId,
          relatedEntity: pair,
          metadata: { count: info.count },
        });
      }
    }

    if (createdAlerts.length > 0) {
      await this.notifications.notifyRole('SUPER_ADMIN', {
        title: 'Risk Detection Alerts Raised',
        message: `${createdAlerts.length} new risk alert(s) require human review.`,
        category: 'WARNING',
        link: '/super-admin/fraud-alerts',
        dedupeKey: `fraud-scan:${now.toISOString().slice(0, 13)}`,
      });
    }

    await this.audit.log({
      actorUserId: actor.id,
      action: 'FRAUD_SCAN_EXECUTED',
      entityType: 'FraudAlert',
      metadata: { newAlerts: createdAlerts.length },
    });

    return { scannedAt: now.toISOString(), newAlertsCreated: createdAlerts.length, createdAlerts };
  }

  async listFraudAlerts(status?: FraudAlertStatus) {
    return this.prisma.fraudAlert.findMany({
      where: status ? { status } : undefined,
      orderBy: { detectedAt: 'desc' },
      take: 100,
    });
  }

  async reviewFraudAlert(
    actor: AuthUser,
    id: string,
    status: FraudAlertStatus,
    reviewNotes?: string,
  ) {
    const alert = await this.prisma.fraudAlert.findUnique({ where: { id } });
    if (!alert) throw new NotFoundException('Fraud alert not found');

    const updated = await this.prisma.fraudAlert.update({
      where: { id },
      data: {
        status,
        reviewedById: actor.id,
        reviewNotes: reviewNotes?.trim() || null,
        reviewedAt: new Date(),
      },
    });

    await this.audit.log({
      actorUserId: actor.id,
      action: 'FRAUD_ALERT_REVIEWED',
      entityType: 'FraudAlert',
      entityId: id,
      metadata: { status, reviewNotes },
    });

    return updated;
  }

  // ── System Health Monitoring (Read-Only, Secret-Safe) ─────────────
  async getSystemHealth() {
    const started = Date.now();

    // Database check
    let dbStatus: 'HEALTHY' | 'UNAVAILABLE' = 'HEALTHY';
    let dbLatencyMs = 0;
    try {
      const t0 = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      dbLatencyMs = Date.now() - t0;
    } catch {
      dbStatus = 'UNAVAILABLE';
    }

    // Blockchain RPC & V2/V3 checks
    let rpcStatus: 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' = 'UNAVAILABLE';
    let rpcLatencyMs = 0;
    let chainId: number | null = null;
    let latestBlock: number | null = null;
    try {
      const t0 = Date.now();
      if (this.blockchainV3?.isV3Configured()) {
        const net = await this.blockchainV3.validateChainId();
        rpcLatencyMs = Date.now() - t0;
        chainId = net.chainId;
        latestBlock = net.blockNumber;
        rpcStatus = net.reachable ? (rpcLatencyMs > 3000 ? 'DEGRADED' : 'HEALTHY') : 'UNAVAILABLE';
      }
    } catch {
      rpcStatus = 'UNAVAILABLE';
    }

    const redisActive = this.issuanceJobs.isRedisQueueActive();
    const storageProvider = this.storage.getActiveProvider();

    const oneDayAgo = new Date(Date.now() - 24 * 3600 * 1000);
    const [pendingTxCount, failedTxCount24h, totalTxCount24h] = await Promise.all([
      this.prisma.certificateTransaction.count({
        where: { txStatus: { in: [TxStatus.PENDING, TxStatus.SUBMITTED] } },
      }),
      this.prisma.certificateTransaction.count({
        where: { txStatus: TxStatus.FAILED, updatedAt: { gte: oneDayAgo } },
      }),
      this.prisma.certificateTransaction.count({
        where: { createdAt: { gte: oneDayAgo } },
      }),
    ]);

    const txFailureRatePct =
      totalTxCount24h > 0 ? Math.round((failedTxCount24h / totalTxCount24h) * 1000) / 10 : 0;

    return {
      overall:
        dbStatus === 'UNAVAILABLE'
          ? 'UNAVAILABLE'
          : rpcStatus === 'UNAVAILABLE' || !redisActive
            ? 'DEGRADED'
            : 'HEALTHY',
      checkedAt: new Date().toISOString(),
      apiResponseTimeMs: Date.now() - started,
      services: [
        { name: 'Backend API', status: 'HEALTHY', latencyMs: Date.now() - started },
        { name: 'PostgreSQL Database', status: dbStatus, latencyMs: dbLatencyMs },
        {
          name: 'Blockchain RPC (Sepolia)',
          status: rpcStatus,
          latencyMs: rpcLatencyMs,
          detail: chainId ? `Chain ${chainId} • Block #${latestBlock}` : 'Unreachable',
        },
        {
          name: 'V2 & V3 Contracts',
          status: this.blockchain.isConfigured() && this.blockchainV3?.isV3Configured() ? 'HEALTHY' : 'DEGRADED',
          detail: `V2: ${this.blockchain.getContractAddress()} | V3: ${this.blockchainV3?.getV3Address() ?? 'N/A'}`,
        },
        {
          name: 'Redis / BullMQ Queue',
          status: redisActive ? 'HEALTHY' : 'DEGRADED',
          detail: redisActive ? 'Connected' : 'Disconnected (In-process async fallback active)',
        },
        {
          name: 'Artifact Storage',
          status: storageProvider === 's3' ? 'HEALTHY' : 'DEGRADED',
          detail: storageProvider === 's3' ? 'S3 Persistent Storage' : 'LOCAL (Ephemeral on container restart)',
        },
      ],
      metrics: {
        pendingTxCount,
        failedTxCount24h,
        totalTxCount24h,
        txFailureRatePct,
      },
    };
  }

  // ── Read-Only Reconciliation Inspection Report (Never auto-retries FAILED) ──
  async getReconciliationReport() {
    const txs = await this.prisma.certificateTransaction.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 40,
      include: {
        certificate: {
          select: {
            certificateId: true,
            status: true,
            contractVersion: true,
            institutionId: true,
          },
        },
      },
    });

    const items = await Promise.all(
      txs.map(async tx => {
        let onChainExists: boolean | null = null;
        if (this.blockchainV3?.isV3Configured() && tx.certificate.contractVersion === 'V3') {
          const cred = await this.blockchainV3
            .getCredentialSafe(tx.certificate.certificateId)
            .catch(() => null);
          onChainExists = Boolean(cred);
        }

        const mismatch =
          (tx.txStatus === TxStatus.CONFIRMED && onChainExists === false) ||
          (tx.txStatus === TxStatus.FAILED && onChainExists === true) ||
          (tx.txStatus === TxStatus.PENDING &&
            Date.now() - new Date(tx.updatedAt).getTime() > 120000);

        let recommendation = 'No action required';
        if (tx.txStatus === TxStatus.FAILED && !onChainExists) {
          recommendation =
            'Verify institution on-chain approval and explicitly authorize retry if eligible (never auto-retried).';
        } else if (tx.txStatus === TxStatus.FAILED && onChainExists) {
          recommendation = 'Credential exists on-chain; safe to reconcile DB status to CONFIRMED/ACTIVE.';
        } else if (tx.txStatus === TxStatus.PENDING || tx.txStatus === TxStatus.SUBMITTED) {
          recommendation = 'Run safe reconciliation check against receipt/on-chain state.';
        }

        return {
          id: tx.id,
          certificateId: tx.certificate.certificateId,
          certStatus: tx.certificate.status,
          contractVersion: tx.certificate.contractVersion,
          txStatus: tx.txStatus,
          txHash: tx.txHash,
          attemptCount: tx.attemptCount,
          errorMessage: tx.errorMessage,
          onChainExists,
          mismatch,
          recommendation,
          updatedAt: tx.updatedAt,
        };
      }),
    );

    const summary = {
      totalInspected: items.length,
      confirmed: items.filter(i => i.txStatus === TxStatus.CONFIRMED).length,
      failed: items.filter(i => i.txStatus === TxStatus.FAILED).length,
      pendingOrStuck: items.filter(
        i => i.txStatus === TxStatus.PENDING || i.txStatus === TxStatus.SUBMITTED,
      ).length,
      mismatches: items.filter(i => i.mismatch).length,
    };

    return { summary, items };
  }
}
