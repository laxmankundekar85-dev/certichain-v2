import { BlockchainIndexerService } from './blockchain-indexer.service';

describe('BlockchainIndexerService', () => {
  const makeService = () => {
    const prisma: any = {
      blockchainIndexerState: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      blockchainEventLog: { create: jest.fn(), updateMany: jest.fn() },
    };
    const v3Addr = '0x0000000000000000000000000000000000000003';
    const v3Service: any = {
      isV3Configured: jest.fn().mockReturnValue(true),
      getV3Address: jest.fn().mockReturnValue(v3Addr),
      getV3Abi: jest.fn().mockReturnValue([]),
      getProvider: jest.fn(),
    };
    const config: any = { get: jest.fn().mockImplementation((_k: string, d?: any) => d) };
    return { service: new BlockchainIndexerService(prisma, v3Service, config), prisma, v3Service };
  };

  it('deduplicates already indexed events on unique constraint P2002', async () => {
    const { service, prisma } = makeService();
    prisma.blockchainEventLog.create.mockRejectedValueOnce({ code: 'P2002' });

    const saved = await service.persistEventIdempotently('0xV3', 'sepolia', {
      transactionHash: '0xtx1',
      index: 0,
      blockNumber: 100,
      blockHash: '0xblock100',
    } as any);

    expect(saved).toBe(false);
  });

  it('detects chain reorg and marks affected events as removed', async () => {
    const { service, prisma, v3Service } = makeService();
    const provider = {
      getBlockNumber: jest.fn().mockResolvedValue(105),
      getBlock: jest
        .fn()
        .mockResolvedValueOnce({ hash: '0xNEW_FORK_HASH' }) // block 100 changed!
        .mockResolvedValueOnce({ hash: '0xblock105' }),
      getLogs: jest.fn().mockResolvedValue([]),
    };
    v3Service.getProvider.mockReturnValue(provider);

    prisma.blockchainIndexerState.findUnique.mockResolvedValue({
      contractAddress: '0x0000000000000000000000000000000000000003',
      lastProcessedBlock: 100n,
      lastBlockHash: '0xOLD_HASH',
    });

    const res = await service.syncV3Events();

    expect(res.reorgDetected).toBe(true);
    expect(prisma.blockchainEventLog.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { contractAddress: '0x0000000000000000000000000000000000000003', blockNumber: { gte: 95n } },
        data: { removed: true },
      }),
    );
  });
});

