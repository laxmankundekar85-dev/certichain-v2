import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BlockchainContractVersion, CertificateStatus, TxStatus } from '@prisma/client';
import * as Bull from 'bull';
import Redis, { RedisOptions } from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface IssuanceJobPayload {
  certDbId: string;
  txDbId: string;
  certificateId: string;
  certificateHash: string;
  institutionId: string;
  institutionName: string;
  walletAddress: string | null;
  actorUserId: string;
  studentEmail: string;
  idempotencyKey: string;
  contractVersion?: BlockchainContractVersion;
  expiresAtUnix?: number;
}

@Injectable()
export class CertificateIssuanceJobService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CertificateIssuanceJobService.name);
  private queue?: Bull.Queue<IssuanceJobPayload>;
  private usingBull = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly blockchain: BlockchainService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = this.config.get<string>('REDIS_URL')?.trim();
    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = this.config.get<number>('REDIS_PORT', 6379);
    const password = this.config.get<string>('REDIS_PASSWORD');
    const useTls =
      this.config.get<string>('REDIS_TLS') === 'true' || Boolean(redisUrl?.startsWith('rediss://'));

    const probeOpts: RedisOptions = {
      lazyConnect: true,
      connectTimeout: 2500,
      maxRetriesPerRequest: 0,
      retryStrategy: () => null,
      ...(useTls ? { tls: { rejectUnauthorized: false } } : {}),
    };

    // Only attempt Bull initialization if Redis is reachable quickly
    const probe = redisUrl
      ? new Redis(redisUrl, probeOpts)
      : new Redis({
          ...probeOpts,
          host,
          port,
          password: password || undefined,
        });

    probe.on('error', () => undefined);

    try {
      await probe.connect();
      await probe.ping();
      probe.disconnect(false);

      const bullRedisOpts: RedisOptions = {
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        connectTimeout: 5000,
        ...(useTls ? { tls: { rejectUnauthorized: false } } : {}),
      };

      const bullOpts: Bull.QueueOptions = redisUrl
        ? {
            createClient: () => new Redis(redisUrl, bullRedisOpts),
          }
        : {
            redis: {
              ...bullRedisOpts,
              host,
              port,
              password: password || undefined,
            },
          };

      this.queue = new Bull<IssuanceJobPayload>('certificate-issuance', {
        ...bullOpts,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 3000 },
          removeOnComplete: 100,
          removeOnFail: 200,
        },
      });

      this.queue.on('error', err => {
        this.logger.warn(`Bull queue error: ${err.message}`);
      });

      this.queue.process(async job => {
        await this.processIssuance(job.data);
      });

      this.usingBull = true;
      this.logger.log('Bull certificate-issuance queue connected to Redis');
    } catch {
      probe.disconnect(false);
      this.usingBull = false;
      this.logger.warn(
        'Redis unavailable — using safe in-process async queue fallback for certificate issuance',
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.queue) {
      await this.queue.close();
    }
  }

  isRedisQueueActive(): boolean {
    return this.usingBull;
  }

  async enqueue(payload: IssuanceJobPayload): Promise<void> {
    if (this.usingBull && this.queue) {
      await this.queue.add(payload, { jobId: payload.idempotencyKey });
      return;
    }

    setImmediate(() => {
      void this.processIssuance(payload);
    });
  }

  /**
   * Idempotent issuance processor:
   * 1. Checks DB transaction status — skips if already CONFIRMED.
   * 2. Checks on-chain state first — if already registered on-chain, reconciles DB without re-submitting.
   * 3. Otherwise submits transaction and updates DB atomically.
   */
  async processIssuance(payload: IssuanceJobPayload): Promise<void> {
    const existingTx = await this.prisma.certificateTransaction.findUnique({
      where: { id: payload.txDbId },
    });

    if (!existingTx || existingTx.txStatus === TxStatus.CONFIRMED) {
      return;
    }

    try {
      const useV3 =
        payload.contractVersion === BlockchainContractVersion.V3 &&
        Boolean(this.blockchainV3?.isV3Configured());

      if (useV3 && this.blockchainV3) {
        const onChainV3 = await this.blockchainV3.getCredentialSafe(payload.certificateId);
        if (onChainV3) {
          this.logger.log(`V3 Credential ${payload.certificateId} already on-chain; reconciling`);
          await this.prisma.$transaction([
            this.prisma.certificateTransaction.update({
              where: { id: payload.txDbId },
              data: { txStatus: TxStatus.CONFIRMED, confirmedAt: new Date() },
            }),
            this.prisma.certificate.update({
              where: { id: payload.certDbId },
              data: { status: CertificateStatus.ACTIVE },
            }),
          ]);
          return;
        }

        const receipt = await this.blockchainV3.issueCredential(
          payload.certificateId,
          payload.certificateHash,
          payload.institutionId,
          payload.expiresAtUnix ?? 0,
          undefined,
          async txHash => {
            await this.prisma.certificateTransaction.update({
              where: { id: payload.txDbId },
              data: { txHash, txStatus: TxStatus.SUBMITTED, submittedAt: new Date() },
            });
          },
        );

        await this.prisma.$transaction([
          this.prisma.certificateTransaction.update({
            where: { id: payload.txDbId },
            data: {
              txHash: receipt.txHash,
              txStatus: TxStatus.CONFIRMED,
              blockNumber: BigInt(receipt.blockNumber),
              gasUsed: BigInt(receipt.gasUsed),
              contractAddress: receipt.contractAddress,
              network: receipt.network,
              confirmedAt: new Date(),
            },
          }),
          this.prisma.certificate.update({
            where: { id: payload.certDbId },
            data: { status: CertificateStatus.ACTIVE },
          }),
        ]);
        return;
      }

      if (!this.blockchain.isConfigured()) {
        throw new Error('Smart contract address is not configured in CONTRACT_ADDRESS');
      }

      // Duplicate-prevention check: see if already recorded on-chain
      const onChain = await this.blockchain.getCertificate(payload.certificateId);
      if (onChain) {
        this.logger.log(
          `Certificate ${payload.certificateId} already exists on-chain; reconciling DB state`,
        );
        await this.prisma.$transaction([
          this.prisma.certificateTransaction.update({
            where: { id: payload.txDbId },
            data: { txStatus: TxStatus.CONFIRMED, confirmedAt: new Date() },
          }),
          this.prisma.certificate.update({
            where: { id: payload.certDbId },
            data: { status: CertificateStatus.ACTIVE },
          }),
        ]);
        return;
      }

      await this.blockchain.ensureInstitutionAuthorized(
        payload.institutionId,
        payload.institutionName,
        payload.walletAddress,
      );

      const receipt = await this.blockchain.issueCertificate(
        payload.certificateId,
        payload.certificateHash,
        payload.institutionId,
        async txHash => {
          await this.prisma.certificateTransaction.update({
            where: { id: payload.txDbId },
            data: {
              txHash,
              txStatus: TxStatus.SUBMITTED,
              submittedAt: new Date(),
            },
          });
        },
      );

      await this.prisma.$transaction([
        this.prisma.certificateTransaction.update({
          where: { id: payload.txDbId },
          data: {
            txHash: receipt.txHash,
            txStatus: TxStatus.CONFIRMED,
            blockNumber: BigInt(receipt.blockNumber),
            gasUsed: BigInt(receipt.gasUsed),
            contractAddress: receipt.contractAddress,
            network: receipt.network,
            confirmedAt: new Date(),
          },
        }),
        this.prisma.certificate.update({
          where: { id: payload.certDbId },
          data: { status: CertificateStatus.ACTIVE },
        }),
      ]);

      await this.audit.log({
        actorUserId: payload.actorUserId,
        action: 'CERTIFICATE_ISSUED',
        entityType: 'Certificate',
        entityId: payload.certDbId,
        metadata: {
          certificateId: payload.certificateId,
          txHash: receipt.txHash,
          blockNumber: receipt.blockNumber,
        },
      });

      await this.notifications.send({
        recipientEmail: payload.studentEmail,
        subject: `New Academic Certificate Issued (${payload.certificateId})`,
        message: `Your certificate for ${payload.institutionName} has been confirmed on the blockchain.`,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Blockchain issuance failed for ${payload.certificateId}: ${errorMessage}`);

      await this.prisma.$transaction([
        this.prisma.certificateTransaction.update({
          where: { id: payload.txDbId },
          data: {
            txStatus: TxStatus.FAILED,
            errorMessage,
            attemptCount: { increment: 1 },
          },
        }),
        this.prisma.certificate.update({
          where: { id: payload.certDbId },
          data: { status: CertificateStatus.FAILED },
        }),
      ]);
    }
  }
}

