import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BlockchainContractVersion, CertificateStatus, MerkleAnchorStatus, Prisma } from '@prisma/client';
import { EventLog, Interface, Log } from 'ethers';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainV3Service } from './blockchain-v3.service';

@Injectable()
export class BlockchainIndexerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BlockchainIndexerService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly v3Service: BlockchainV3Service,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    const intervalMs = this.config.get<number>('INDEXER_INTERVAL_MS', 30000);
    if (intervalMs > 0 && this.config.get<string>('NODE_ENV') !== 'test') {
      this.timer = setInterval(() => {
        void this.syncV3Events().catch(() => undefined);
      }, intervalMs);
      this.timer.unref?.();
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async syncV3Events(): Promise<{ processed: number; reorgDetected: boolean }> {
    if (!this.v3Service.isV3Configured()) {
      return { processed: 0, reorgDetected: false };
    }

    const contractAddress = this.v3Service.getV3Address();
    const network = this.config.get<string>('BLOCKCHAIN_NETWORK', 'hardhat-local');
    const chainId = this.config.get<number>('CHAIN_ID', 31337);
    const confirmations = this.config.get<number>('TX_CONFIRMATIONS', 1);

    const provider = this.v3Service.getProvider();
    let latestBlock: number;
    try {
      latestBlock = await provider.getBlockNumber();
    } catch {
      return { processed: 0, reorgDetected: false };
    }

    const safeToBlock = Math.max(0, latestBlock - Math.max(0, confirmations - 1));
    let state = await this.prisma.blockchainIndexerState.findUnique({
      where: { contractAddress },
    });

    if (!state) {
      state = await this.prisma.blockchainIndexerState.create({
        data: {
          contractAddress,
          contractVersion: BlockchainContractVersion.V3,
          network,
          chainId,
          lastProcessedBlock: BigInt(0),
        },
      });
    }

    let fromBlock = Number(state.lastProcessedBlock) > 0 ? Number(state.lastProcessedBlock) + 1 : 0;
    let reorgDetected = false;

    // Reorg check: verify the hash of lastProcessedBlock matches what we recorded
    if (Number(state.lastProcessedBlock) > 0 && state.lastBlockHash) {
      const prevBlock = await provider.getBlock(Number(state.lastProcessedBlock));
      if (prevBlock && prevBlock.hash && prevBlock.hash !== state.lastBlockHash) {
        reorgDetected = true;
        const rollbackFrom = Math.max(0, Number(state.lastProcessedBlock) - 5);
        await this.prisma.blockchainEventLog.updateMany({
          where: {
            contractAddress,
            blockNumber: { gte: BigInt(rollbackFrom) },
          },
          data: { removed: true },
        });
        fromBlock = rollbackFrom;
        this.logger.warn(`Chain reorg detected on ${contractAddress}; rolling back to block ${rollbackFrom}`);
      }
    }

    if (fromBlock > safeToBlock) {
      return { processed: 0, reorgDetected };
    }

    const iface = new Interface(this.v3Service.getV3Abi());
    const logs = await provider.getLogs({
      address: contractAddress,
      fromBlock,
      toBlock: safeToBlock,
    });
    let processed = 0;

    for (const log of logs) {
      let parsedName = 'ContractEvent';
      const argsObj: Record<string, string> = {};
      try {
        const parsed = iface.parseLog(log);
        if (parsed) {
          parsedName = parsed.name;
          parsed.fragment.inputs.forEach((input, i) => {
            const val = parsed.args[i];
            argsObj[input.name] = typeof val === 'bigint' ? val.toString() : String(val);
          });
        }
      } catch {
        parsedName = 'RawEvent';
      }
      const saved = await this.persistEventIdempotently(
        contractAddress,
        network,
        log,
        parsedName,
        argsObj,
      );
      if (saved) processed++;
    }

    const endBlock = await provider.getBlock(safeToBlock);
    await this.prisma.blockchainIndexerState.update({
      where: { contractAddress },
      data: {
        lastProcessedBlock: BigInt(safeToBlock),
        lastBlockHash: endBlock?.hash ?? null,
      },
    });

    return { processed, reorgDetected };
  }

  async persistEventIdempotently(
    contractAddress: string,
    network: string,
    log: Log | EventLog,
    overrideName?: string,
    overrideArgs?: Record<string, string>,
  ): Promise<boolean> {
    const eventName =
      overrideName ?? ('fragment' in log && log.fragment ? log.fragment.name : 'UnknownEvent');
    const argsObj: Record<string, string> = overrideArgs ?? {};
    if (!overrideArgs && 'args' in log && log.args) {
      for (const [k, v] of Object.entries(log.args)) {
        if (!/^\d+$/.test(k)) {
          argsObj[k] = typeof v === 'bigint' ? v.toString() : String(v);
        }
      }
    }
    const entityId =
      argsObj.credentialId ?? argsObj.batchId ?? argsObj.institutionId ?? argsObj.issuer ?? null;

    try {
      await this.prisma.blockchainEventLog.create({
        data: {
          contractAddress,
          network,
          eventName,
          txHash: log.transactionHash,
          logIndex: log.index,
          blockNumber: BigInt(log.blockNumber),
          blockHash: log.blockHash,
          entityId,
          payload: argsObj as Prisma.InputJsonValue,
        },
      });
      await this.reconcileDatabaseFromEvent(eventName, argsObj, log.transactionHash, log.blockNumber);
      return true;
    } catch (err) {
      // Unique constraint (txHash, logIndex) -> already processed (idempotent)
      if ((err as { code?: string }).code === 'P2002') {
        return false;
      }
      throw err;
    }
  }

  private async reconcileDatabaseFromEvent(
    eventName: string,
    args: Record<string, string>,
    txHash: string,
    blockNumber: number,
  ): Promise<void> {
    if (eventName === 'BatchRootRegistered' && args.merkleRoot) {
      await this.prisma.batchMerkleAnchor.updateMany({
        where: { merkleRoot: args.merkleRoot, status: MerkleAnchorStatus.PENDING },
        data: {
          status: MerkleAnchorStatus.CONFIRMED,
          txHash,
          blockNumber: BigInt(blockNumber),
        },
      });
    } else if (eventName === 'CredentialRevoked' && args.credentialId) {
      await this.prisma.certificate.updateMany({
        where: {
          contractVersion: BlockchainContractVersion.V3,
          transactions: { some: { txHash } },
          status: { not: CertificateStatus.REVOKED },
        },
        data: { status: CertificateStatus.REVOKED },
      });
    }
  }

  async getStates() {
    const states = await this.prisma.blockchainIndexerState.findMany();
    return states.map(s => ({
      ...s,
      lastProcessedBlock: s.lastProcessedBlock.toString(),
    }));
  }

  async getRecentEvents(limit = 50) {
    const events = await this.prisma.blockchainEventLog.findMany({
      where: { removed: false },
      orderBy: [{ blockNumber: 'desc' }, { logIndex: 'desc' }],
      take: limit,
    });
    return events.map(e => ({
      ...e,
      blockNumber: e.blockNumber.toString(),
    }));
  }
}

