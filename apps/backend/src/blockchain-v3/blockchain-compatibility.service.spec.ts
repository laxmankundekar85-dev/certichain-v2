import { sha256HexToBytes32 } from '../common/utils/sha256.util';
import { BlockchainCompatibilityService } from './blockchain-compatibility.service';
import { MerkleTreeService } from './merkle-tree.service';

describe('BlockchainCompatibilityService', () => {
  it('routes V2 certificates to V2 contract and V3 certificates to V3 contract', async () => {
    const hashHex = 'b'.repeat(64);
    const prisma: any = {
      certificate: { findUnique: jest.fn() },
      batchMerkleProof: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const v2: any = {
      isConfigured: jest.fn().mockReturnValue(true),
      getContractAddress: () => '0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f',
      getNetworkName: () => 'sepolia',
      getCertificate: jest.fn().mockResolvedValue({
        status: 0,
        certHash: sha256HexToBytes32(hashHex),
      }),
    };
    const v3: any = {
      isV3Configured: jest.fn().mockReturnValue(true),
      getV3Address: () => '0xV3',
      verifyCredential: jest.fn().mockResolvedValue({ valid: true, effectiveStatus: 1 }),
    };

    const service = new BlockchainCompatibilityService(
      prisma,
      v2,
      v3,
      new MerkleTreeService(),
      { log: jest.fn() } as any,
    );

    prisma.certificate.findUnique.mockResolvedValueOnce({
      certificateId: 'CERT-V2-1',
      certificateHash: hashHex,
      contractVersion: 'V2',
    });
    const v2Res = await service.verifyUnified('CERT-V2-1');
    expect(v2Res.contractVersion).toBe('V2');
    expect(v2Res.onChainValid).toBe(true);
    expect(v2.getCertificate).toHaveBeenCalledWith('CERT-V2-1');

    prisma.certificate.findUnique.mockResolvedValueOnce({
      certificateId: 'CERT-V3-1',
      certificateHash: hashHex,
      contractVersion: 'V3',
    });
    const v3Res = await service.verifyUnified('CERT-V3-1');
    expect(v3Res.contractVersion).toBe('V3');
    expect(v3Res.onChainValid).toBe(true);
    expect(v3.verifyCredential).toHaveBeenCalledWith('CERT-V3-1', hashHex);
  });
});

