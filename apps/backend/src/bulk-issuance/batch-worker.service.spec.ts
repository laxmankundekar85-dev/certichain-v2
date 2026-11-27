import { BatchItemStatus, BatchStatus, CertificateStatus } from '@prisma/client';
import { BatchWorkerService } from './batch-worker.service';

describe('BatchWorkerService', () => {
  const makeWorker = () => {
    const prisma: any = {
      credentialBatch: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
      },
      credentialBatchItem: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
      },
      batchProcessingAttempt: { update: jest.fn() },
      certificate: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      certificateTransaction: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      credentialStatusHistory: { create: jest.fn() },
      student: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
      user: { findUnique: jest.fn(), create: jest.fn() },
      $transaction: jest.fn(async (arg: any) => Promise.all(arg)),
    };
    const config: any = { get: jest.fn().mockImplementation((_k: string, d?: any) => d) };
    const storage: any = { saveFile: jest.fn(), getFile: jest.fn(), getActiveProvider: () => 'local' };
    const blockchain: any = {
      isConfigured: jest.fn().mockReturnValue(true),
      getCertificate: jest.fn().mockResolvedValue(null),
      issueCertificate: jest.fn().mockResolvedValue({ txHash: '0xtx1', blockNumber: 12 }),
      getNetworkName: () => 'sepolia',
      getContractAddress: () => '0xcontract',
    };
    const audit: any = { log: jest.fn() };
    const notifications: any = { send: jest.fn() };
    const pdfService: any = { generateTemplatedPdf: jest.fn().mockResolvedValue(Buffer.from('PDF')) };
    const qrService: any = {
      getVerificationUrl: (id: string) => `http://localhost:5173/verify/${id}`,
      generateQrBuffer: jest.fn().mockResolvedValue(Buffer.from('QR')),
    };

    const worker = new BatchWorkerService(
      config,
      prisma,
      storage,
      blockchain,
      audit,
      notifications,
      pdfService,
      qrService,
    );
    return { worker, prisma, blockchain, pdfService };
  };

  const baseBatch = {
    id: 'batch-1',
    batchCode: 'BATCH-2026-XYZ',
    institutionId: 'inst-1',
    issuerId: null,
    schemaVersionId: null,
    status: BatchStatus.PROCESSING,
    institution: {
      id: 'inst-1',
      name: 'Tech Univ',
      officialEmail: 'admin@tech.edu',
      walletAddress: '0x1234',
    },
    credentialType: { id: 'ct-1', code: 'DEGREE', name: 'Degree Certificate' },
    templateVersion: {
      id: 'tv-1',
      layout: 'LANDSCAPE' as const,
      primaryColor: '#000',
      accentColor: '#111',
      logoKey: null,
      signatureKey: null,
      footerText: null,
      dynamicFields: [],
    },
  };

  it('skips duplicate issuance when certificate is already ACTIVE (idempotency)', async () => {
    const { worker, prisma, blockchain, pdfService } = makeWorker();
    prisma.credentialBatchItem.findUnique.mockResolvedValue({
      id: 'item-1',
      status: BatchItemStatus.FAILED,
      certificateDbId: 'cert-db-1',
      idempotencyKey: 'batch:batch-1:row:1',
    });
    prisma.certificate.findUnique.mockResolvedValue({
      id: 'cert-db-1',
      certificateId: 'CERT-2026-0001',
      status: CertificateStatus.ACTIVE,
    });

    const ok = await worker.processSingleItem(baseBatch, 'item-1');

    expect(ok).toBe(true);
    expect(pdfService.generateTemplatedPdf).not.toHaveBeenCalled();
    expect(blockchain.issueCertificate).not.toHaveBeenCalled();
  });

  it('reconciles existing on-chain certificate without submitting a duplicate blockchain transaction', async () => {
    const { worker, prisma, blockchain } = makeWorker();
    prisma.credentialBatchItem.findUnique.mockResolvedValue({
      id: 'item-2',
      status: BatchItemStatus.FAILED,
      certificateDbId: 'cert-db-2',
      idempotencyKey: 'batch:batch-1:row:2',
    });
    prisma.certificate.findUnique.mockResolvedValue({
      id: 'cert-db-2',
      certificateId: 'CERT-2026-0002',
      certificateHash: 'a'.repeat(64),
      status: CertificateStatus.PENDING,
    });
    prisma.certificateTransaction.findFirst.mockResolvedValue({
      id: 'tx-2',
      txHash: '0xexisting',
      blockNumber: 10n,
    });
    blockchain.getCertificate.mockResolvedValue({ status: 0, certHash: '0x' + 'a'.repeat(64) });

    const ok = await worker.processSingleItem(baseBatch, 'item-2');

    expect(ok).toBe(true);
    expect(blockchain.issueCertificate).not.toHaveBeenCalled();
    expect(prisma.certificate.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: CertificateStatus.ACTIVE } }),
    );
  });

  it('marks batch PARTIALLY_COMPLETED when one item fails and another succeeds', async () => {
    const { worker, prisma, blockchain } = makeWorker();
    prisma.credentialBatch.findUnique.mockResolvedValue(baseBatch);
    prisma.credentialBatch.findUniqueOrThrow.mockResolvedValue(baseBatch);
    prisma.credentialBatchItem.findMany.mockResolvedValue([{ id: 'item-a' }, { id: 'item-b' }]);
    jest
      .spyOn(worker, 'processSingleItem')
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    prisma.credentialBatchItem.count
      .mockResolvedValueOnce(1) // completed
      .mockResolvedValueOnce(1) // failed
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1);
    prisma.credentialBatch.update.mockImplementation(async ({ data }: any) => ({
      ...baseBatch,
      ...data,
    }));

    await worker.processBatch({ batchId: 'batch-1', attemptId: 'att-1', actorUserId: 'admin-1' });

    expect(blockchain.issueCertificate).not.toHaveBeenCalled();
    expect(prisma.credentialBatch.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: BatchStatus.PARTIALLY_COMPLETED }),
      }),
    );
  });
});

