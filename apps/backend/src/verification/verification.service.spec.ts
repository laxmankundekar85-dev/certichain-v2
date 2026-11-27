import { CertificateStatus, VerificationMethod, VerificationResult } from '@prisma/client';
import { VerificationService } from './verification.service';

describe('VerificationService', () => {
  const makeService = () => {
    const prisma: any = {
      certificate: { findUnique: jest.fn() },
      verificationLog: { create: jest.fn() },
    };
    const blockchain: any = {
      getNetworkName: jest.fn().mockReturnValue('sepolia'),
      getCertificate: jest.fn().mockResolvedValue({
        status: 0,
        certHash: '0x' + 'a'.repeat(64),
        revocationReason: '',
        issuedBy: '0x1234',
        issuedAt: 1700000000n,
      }),
      isAuthorizedIssuer: jest.fn().mockResolvedValue(true),
    };
    const config: any = {
      get: jest.fn().mockReturnValue('https://sepolia.etherscan.io'),
    };
    const service = new VerificationService(prisma, blockchain, config);
    return { service, prisma, blockchain };
  };

  const baseCert = {
    id: 'db-1',
    certificateId: 'CERT-2026-0001',
    certificateHash: 'a'.repeat(64),
    courseName: 'B.Tech CS',
    issueDate: new Date('2026-01-10T00:00:00Z'),
    expiresAt: null,
    status: CertificateStatus.ACTIVE,
    institution: { name: 'Tech University' },
    student: { user: { name: 'Aarav' } },
    transactions: [{ txHash: '0xabc', status: 'CONFIRMED' }],
    revocation: null,
  };

  it('returns SUSPENDED when certificate status is SUSPENDED', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findUnique.mockResolvedValue({
      ...baseCert,
      status: CertificateStatus.SUSPENDED,
    });

    const res = await service.verifyById('CERT-2026-0001', VerificationMethod.MANUAL_ID, '127.0.0.1');
    expect(res.result).toBe(VerificationResult.SUSPENDED);
  });

  it('returns EXPIRED when expiresAt is in the past even if DB status is still ACTIVE', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findUnique.mockResolvedValue({
      ...baseCert,
      status: CertificateStatus.ACTIVE,
      expiresAt: new Date('2020-01-01T00:00:00Z'),
    });

    const res = await service.verifyById('CERT-2026-0001', VerificationMethod.QR_SCAN);
    expect(res.result).toBe(VerificationResult.EXPIRED);
  });

  it('returns SUPERSEDED when certificate status is SUPERSEDED', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findUnique.mockResolvedValue({
      ...baseCert,
      status: CertificateStatus.SUPERSEDED,
    });

    const res = await service.verifyById('CERT-2026-0001', VerificationMethod.MANUAL_ID);
    expect(res.result).toBe(VerificationResult.SUPERSEDED);
  });

  it('returns VERIFIED when certificate status is REINSTATED and on-chain valid', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findUnique.mockResolvedValue({
      ...baseCert,
      status: CertificateStatus.REINSTATED,
    });

    const res = await service.verifyById('CERT-2026-0001', VerificationMethod.MANUAL_ID);
    expect(res.result).toBe(VerificationResult.VERIFIED);
  });
});
