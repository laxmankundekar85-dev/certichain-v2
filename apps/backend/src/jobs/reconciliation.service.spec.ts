import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { CertificateStatus, TxStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReconciliationService } from './reconciliation.service';

describe('ReconciliationService', () => {
  let service: ReconciliationService;
  let prisma: {
    certificateTransaction: { findMany: jest.Mock; update: jest.Mock };
    certificate: { update: jest.Mock };
    $transaction: jest.Mock;
  };
  let blockchain: {
    isConfigured: jest.Mock;
    getTransactionReceipt: jest.Mock;
    getCertificate: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      certificateTransaction: { findMany: jest.fn(), update: jest.fn() },
      certificate: { update: jest.fn() },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    blockchain = {
      isConfigured: jest.fn().mockReturnValue(true),
      getTransactionReceipt: jest.fn(),
      getCertificate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReconciliationService,
        { provide: PrismaService, useValue: prisma },
        { provide: BlockchainService, useValue: blockchain },
        { provide: AuditService, useValue: { log: jest.fn() } },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((_k: string, def?: unknown) => def) },
        },
      ],
    }).compile();

    service = module.get<ReconciliationService>(ReconciliationService);
  });

  it('should mark transaction CONFIRMED when mined receipt has status 1', async () => {
    prisma.certificateTransaction.findMany.mockResolvedValueOnce([
      {
        id: 'tx-1',
        txHash: '0xabc',
        txStatus: TxStatus.SUBMITTED,
        certificate: { id: 'c-1', certificateId: 'CERT-1' },
      },
    ]);
    blockchain.getTransactionReceipt.mockResolvedValueOnce({
      hash: '0xabc',
      status: 1,
      blockNumber: 42,
      gasUsed: 21000n,
    });

    const summary = await service.reconcilePendingTransactions(0);
    expect(summary).toEqual({ checked: 1, confirmed: 1, failed: 0, skipped: 0 });
    expect(prisma.certificate.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: CertificateStatus.ACTIVE } }),
    );
  });

  it('should mark transaction FAILED when mined receipt reverted (status 0)', async () => {
    prisma.certificateTransaction.findMany.mockResolvedValueOnce([
      {
        id: 'tx-2',
        txHash: '0xdef',
        txStatus: TxStatus.SUBMITTED,
        certificate: { id: 'c-2', certificateId: 'CERT-2' },
      },
    ]);
    blockchain.getTransactionReceipt.mockResolvedValueOnce({
      hash: '0xdef',
      status: 0,
      blockNumber: 43,
      gasUsed: 21000n,
    });

    const summary = await service.reconcilePendingTransactions(0);
    expect(summary).toEqual({ checked: 1, confirmed: 0, failed: 1, skipped: 0 });
    expect(prisma.certificate.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: CertificateStatus.FAILED } }),
    );
  });

  it('should reconcile PENDING tx via on-chain registry without duplicate submission', async () => {
    prisma.certificateTransaction.findMany.mockResolvedValueOnce([
      {
        id: 'tx-3',
        txHash: null,
        txStatus: TxStatus.PENDING,
        certificate: { id: 'c-3', certificateId: 'CERT-3' },
      },
    ]);
    blockchain.getCertificate.mockResolvedValueOnce({
      institutionId: 'inst-1',
      certHash: '0x123',
      issuedBy: '0x456',
      issuedAt: 1700000000,
      status: 0,
      revocationReason: '',
    });

    const summary = await service.reconcilePendingTransactions(0);
    expect(summary).toEqual({ checked: 1, confirmed: 1, failed: 0, skipped: 0 });
  });
});

