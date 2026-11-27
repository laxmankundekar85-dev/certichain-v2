import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BatchItemStatus,
  MerkleAnchorStatus,
  Prisma,
  UserRole,
} from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { AuditService } from '../audit/audit.service';
import { sha256HexToBytes32 } from '../common/utils/sha256.util';
import { BlockchainV3Service } from './blockchain-v3.service';
import { MerkleTreeService } from './merkle-tree.service';

@Injectable()
export class BlockchainCompatibilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly v2Blockchain: BlockchainService,
    private readonly v3Blockchain: BlockchainV3Service,
    private readonly merkle: MerkleTreeService,
    private readonly audit: AuditService,
  ) {}

  async getContractsOverview() {
    return {
      v2: {
        version: 'V2',
        contractName: 'CertiChainRegistry',
        address: this.v2Blockchain.getContractAddress(),
        network: this.v2Blockchain.getNetworkName(),
        configured: this.v2Blockchain.isConfigured(),
      },
      v3: {
        version: 'V3',
        contractName: 'CertiChainRegistryV3',
        address: this.v3Blockchain.getV3Address(),
        configured: this.v3Blockchain.isV3Configured(),
      },
    };
  }

  /**
   * Unified verification across V2 contract, V3 contract, and Merkle batch proofs.
   * Preserves V2 behavior without migrating existing V2 certificates.
   */
  async verifyUnified(certificateId: string) {
    const cert = await this.prisma.certificate.findUnique({
      where: { certificateId },
      include: {
        institution: { select: { id: true, name: true } },
        transactions: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!cert) throw new NotFoundException('Certificate not found');

    const merkleProof = await this.prisma.batchMerkleProof.findFirst({
      where: { certificateId },
      include: { anchor: true },
    });

    if (cert.contractVersion === 'V3' && this.v3Blockchain.isV3Configured()) {
      const v3Result = await this.v3Blockchain.verifyCredential(
        cert.certificateId,
        cert.certificateHash,
      );
      return {
        certificateId: cert.certificateId,
        contractVersion: 'V3',
        onChainValid: v3Result.valid,
        onChainStatus: v3Result.effectiveStatus,
        merkleAnchored: Boolean(merkleProof),
        merkleRoot: merkleProof?.anchor.merkleRoot ?? null,
      };
    }

    // Default V2 path
    const v2Cert = this.v2Blockchain.isConfigured()
      ? await this.v2Blockchain.getCertificate(cert.certificateId)
      : null;

    return {
      certificateId: cert.certificateId,
      contractVersion: 'V2',
      onChainValid: Boolean(
        v2Cert &&
          v2Cert.status === 0 &&
          v2Cert.certHash.toLowerCase() === sha256HexToBytes32(cert.certificateHash).toLowerCase(),
      ),
      onChainStatus: v2Cert?.status ?? null,
      merkleAnchored: Boolean(merkleProof),
      merkleRoot: merkleProof?.anchor.merkleRoot ?? null,
    };
  }

  /**
   * Constructs a domain-separated Merkle tree for a batch's issued certificates,
   * persists proofs off-chain, and registers the Merkle root on CertiChainRegistryV3 if configured.
   */
  async anchorBatch(batchId: string, registerOnChain: boolean, user: AuthUser) {
    const batch = await this.prisma.credentialBatch.findUnique({
      where: { id: batchId },
      include: {
        items: {
          where: { status: BatchItemStatus.COMPLETED, certificateDbId: { not: null } },
          orderBy: { rowNumber: 'asc' },
        },
        merkleAnchor: true,
      },
    });
    if (!batch) throw new NotFoundException('Batch not found');
    if (
      user.role !== UserRole.SUPER_ADMIN &&
      batch.institutionId !== user.institutionId
    ) {
      throw new ForbiddenException('Access denied to another institution batch');
    }
    if (batch.merkleAnchor && batch.merkleAnchor.status === MerkleAnchorStatus.CONFIRMED) {
      throw new BadRequestException('Batch is already Merkle-anchored');
    }
    if (batch.items.length === 0) {
      throw new BadRequestException('Batch has no completed credentials to anchor');
    }

    const certDbIds = batch.items.map(i => i.certificateDbId!).filter(Boolean);
    const certs = await this.prisma.certificate.findMany({
      where: { id: { in: certDbIds } },
      select: { id: true, certificateId: true, certificateHash: true },
    });
    const certMap = new Map(certs.map(c => [c.id, c]));

    const instBytes32 = this.v3Blockchain.toBytes32Id(batch.institutionId);
    const batchBytes32 = this.v3Blockchain.toBytes32Id(batch.id);

    const leafRecords = batch.items.map(item => {
      const cert = certMap.get(item.certificateDbId!);
      if (!cert) {
        throw new BadRequestException(`Missing certificate record for row ${item.rowNumber}`);
      }
      const credBytes32 = this.v3Blockchain.toBytes32Id(cert.certificateId);
      const hashBytes32 = sha256HexToBytes32(cert.certificateHash);
      const leafHash = this.merkle.computeDomainLeaf(
        instBytes32,
        batchBytes32,
        credBytes32,
        hashBytes32,
      );
      return {
        batchItemId: item.id,
        certificateId: cert.certificateId,
        credentialHash: cert.certificateHash,
        leafHash,
      };
    });

    const tree = this.merkle.buildSortedTree(leafRecords.map(r => r.leafHash));

    let txHash: string | null = null;
    let blockNumber: bigint | null = null;
    let status: MerkleAnchorStatus = MerkleAnchorStatus.PENDING;
    let contractAddress: string | null = null;

    if (registerOnChain && this.v3Blockchain.isV3Configured()) {
      const receipt = await this.v3Blockchain.registerBatchRoot(
        batch.id,
        batch.institutionId,
        tree.root,
      );
      txHash = receipt.txHash;
      blockNumber = BigInt(receipt.blockNumber);
      status = MerkleAnchorStatus.CONFIRMED;
      contractAddress = this.v3Blockchain.getV3Address();
    }

    const anchor = await this.prisma.$transaction(async tx => {
      if (batch.merkleAnchor) {
        await tx.batchMerkleAnchor.delete({ where: { id: batch.merkleAnchor.id } });
      }
      const created = await tx.batchMerkleAnchor.create({
        data: {
          batchId: batch.id,
          institutionId: batch.institutionId,
          merkleRoot: tree.root,
          leafCount: leafRecords.length,
          txHash,
          blockNumber,
          contractAddress,
          status,
        },
      });
      await tx.batchMerkleProof.createMany({
        data: leafRecords.map(r => ({
          anchorId: created.id,
          batchItemId: r.batchItemId,
          certificateId: r.certificateId,
          credentialHash: r.credentialHash,
          leafHash: r.leafHash,
          proof: tree.getProof(r.leafHash) as Prisma.InputJsonValue,
        })),
      });
      return created;
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'BATCH_MERKLE_ANCHORED',
      entityType: 'BatchMerkleAnchor',
      entityId: anchor.id,
      metadata: { batchId: batch.id, merkleRoot: tree.root, leafCount: leafRecords.length, txHash },
    });

    return {
      ...anchor,
      blockNumber: anchor.blockNumber?.toString() ?? null,
    };
  }

  async getBatchProof(batchId: string, certificateId?: string) {
    const anchor = await this.prisma.batchMerkleAnchor.findUnique({
      where: { batchId },
      include: {
        proofs: certificateId ? { where: { certificateId } } : { take: 50 },
      },
    });
    if (!anchor) throw new NotFoundException('Merkle anchor not found for this batch');
    return {
      ...anchor,
      blockNumber: anchor.blockNumber?.toString() ?? null,
    };
  }

  async verifyBatchProof(dto: {
    batchId: string;
    institutionId: string;
    credentialId: string;
    credentialHash: string;
    proof: string[];
  }) {
    const anchor = await this.prisma.batchMerkleAnchor.findUnique({
      where: { batchId: dto.batchId },
    });
    const instBytes32 = this.v3Blockchain.toBytes32Id(dto.institutionId);
    const batchBytes32 = this.v3Blockchain.toBytes32Id(dto.batchId);
    const credBytes32 = this.v3Blockchain.toBytes32Id(dto.credentialId);
    const hashBytes32 = sha256HexToBytes32(dto.credentialHash);
    const leaf = this.merkle.computeDomainLeaf(
      instBytes32,
      batchBytes32,
      credBytes32,
      hashBytes32,
    );

    const localValid = anchor
      ? this.merkle.verifyProofLocally(anchor.merkleRoot, leaf, dto.proof) &&
        anchor.status !== MerkleAnchorStatus.REVOKED
      : false;

    let onChainValid: boolean | null = null;
    if (this.v3Blockchain.isV3Configured()) {
      onChainValid = await this.v3Blockchain.verifyBatchProofOnChain(
        dto.batchId,
        dto.institutionId,
        dto.credentialId,
        dto.credentialHash,
        dto.proof,
      );
    }

    return {
      batchId: dto.batchId,
      credentialId: dto.credentialId,
      leafHash: leaf,
      merkleRoot: anchor?.merkleRoot ?? null,
      localValid,
      onChainValid,
      valid: onChainValid !== null ? onChainValid : localValid,
    };
  }
}

