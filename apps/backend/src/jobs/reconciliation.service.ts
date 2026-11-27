import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BlockchainContractVersion, CertificateStatus, TxStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { AuditService } from '../audit/audit.service';

export interface ReconciliationSummary {
  checked: number;
  confirmed: number;
  failed: number;
  skipped: number;
}

@Injectable()
export class ReconciliationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReconciliationService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly blockchain: BlockchainService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  onModuleInit(): void {
    const intervalMs = this.config.get<number>('RECONCILIATION_INTERVAL_MS', 120000);
    if (intervalMs > 0 && this.config.get<string>('NODE_ENV') !== 'test') {
      this.timer = setInterval(() => {
        void this.reconcilePendingTransactions();
      }, intervalMs);
      this.timer.unref?.();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  /**
   * Reconciles stuck PENDING / SUBMITTED transactions older than `staleThresholdMs`
   * against actual on-chain state without issuing duplicate transactions.
   */
  async reconcilePendingTransactions(staleThresholdMs = 120000): Promise<ReconciliationSummary> {
    const summary: ReconciliationSummary = { checked: 0, confirmed: 0, failed: 0, skipped: 0 };

    if (!this.blockchain.isConfigured()) {
      return summary;
    }

    const cutoff = new Date(Date.now() - staleThresholdMs);
    const staleTxs = await this.prisma.certificateTransaction.findMany({
      where: {
        txStatus: { in: [TxStatus.PENDING, TxStatus.SUBMITTED] },
        updatedAt: { lt: cutoff },
      },
      include: {
        certificate: true,
      },
      take: 25,
    });

    for (const tx of staleTxs) {
      summary.checked += 1;
      try {
        // 1. Check receipt if txHash already exists
        if (tx.txHash) {
          const receipt = await this.blockchain.getTransactionReceipt(tx.txHash);
          if (receipt) {
            if (receipt.status === 1) {
              await this.markConfirmed(tx.id, tx.certificate.id, tx.certificate.certificateId, {
                txHash: receipt.hash,
                blockNumber: Number(receipt.blockNumber),
                gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : '0',
              });
              summary.confirmed += 1;
            } else {
              await this.markFailed(tx.id, tx.certificate.id, 'On-chain transaction reverted');
              summary.failed += 1;
            }
            continue;
          }
        }

        // 2. Check on-chain registry by certificateId (covers worker crash after mining)
        const onChain =
          tx.certificate.contractVersion === BlockchainContractVersion.V3 &&
          this.blockchainV3?.isV3Configured()
            ? await this.blockchainV3.getCredentialSafe(tx.certificate.certificateId)
            : await this.blockchain.getCertificate(tx.certificate.certificateId);
        if (onChain) {
          await this.markConfirmed(tx.id, tx.certificate.id, tx.certificate.certificateId, {
            txHash: tx.txHash ?? undefined,
          });
          summary.confirmed += 1;
        } else {
          summary.skipped += 1;
        }
      } catch (error) {
        this.logger.warn(
          `Reconciliation skipped for tx ${tx.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
        summary.skipped += 1;
      }
    }

    if (summary.confirmed > 0 || summary.failed > 0) {
      this.logger.log(`Reconciliation finished: ${JSON.stringify(summary)}`);
    }

    return summary;
  }

  private async markConfirmed(
    txId: string,
    certDbId: string,
    certificateId: string,
    info: { txHash?: string; blockNumber?: number; gasUsed?: string },
  ) {
    await this.prisma.$transaction([
      this.prisma.certificateTransaction.update({
        where: { id: txId },
        data: {
          txStatus: TxStatus.CONFIRMED,
          confirmedAt: new Date(),
          ...(info.txHash ? { txHash: info.txHash } : {}),
          ...(info.blockNumber !== undefined ? { blockNumber: BigInt(info.blockNumber) } : {}),
          ...(info.gasUsed !== undefined ? { gasUsed: BigInt(info.gasUsed) } : {}),
        },
      }),
      this.prisma.certificate.update({
        where: { id: certDbId },
        data: { status: CertificateStatus.ACTIVE },
      }),
    ]);

    await this.audit.log({
      action: 'CERTIFICATE_TX_RECONCILED',
      entityType: 'Certificate',
      entityId: certDbId,
      metadata: { certificateId, ...info },
    });
  }

  private async markFailed(txId: string, certDbId: string, errorMessage: string) {
    await this.prisma.$transaction([
      this.prisma.certificateTransaction.update({
        where: { id: txId },
        data: { txStatus: TxStatus.FAILED, errorMessage },
      }),
      this.prisma.certificate.update({
        where: { id: certDbId },
        data: { status: CertificateStatus.FAILED },
      }),
    ]);
  }
}

