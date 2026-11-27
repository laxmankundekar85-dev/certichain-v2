import { ForbiddenException } from '@nestjs/common';
import { BlockchainContractVersion, CertificateStatus, UserRole } from '@prisma/client';
import { CertificatesService } from './certificates.service';

describe('CertificatesService (Phase 5.5 V2/V3 & IDOR Security)', () => {
  const instAdmin: any = {
    id: 'admin-1',
    role: UserRole.INSTITUTION_ADMIN,
    institutionId: 'inst-1',
  };
  const otherIssuer: any = {
    id: 'iss-2',
    role: UserRole.AUTHORIZED_ISSUER,
    institutionId: 'inst-2',
  };

  const makeService = () => {
    const prisma: any = {
      certificate: { findFirst: jest.fn(), update: jest.fn() },
      revocationLog: { create: jest.fn() },
      $transaction: jest.fn(async (arg: any) => Promise.all(arg)),
    };
    const v2: any = {
      revokeCertificate: jest.fn().mockResolvedValue({ txHash: '0xv2revoke' }),
    };
    const v3: any = {
      isV3Configured: jest.fn().mockReturnValue(true),
      revokeCredential: jest.fn().mockResolvedValue({ txHash: '0xv3revoke' }),
    };
    const service = new CertificatesService(
      prisma,
      {} as any,
      v2,
      { log: jest.fn() } as any,
      {} as any,
      {} as any,
      {} as any,
      v3,
    );
    return { service, prisma, v2, v3 };
  };

  it('blocks AUTHORIZED_ISSUER from reading another institution certificate (IDOR guard)', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findFirst.mockResolvedValue({
      id: 'c-1',
      certificateId: 'CERT-1',
      institutionId: 'inst-1',
      studentId: 'stu-1',
    });

    await expect(service.findOne('CERT-1', otherIssuer)).rejects.toThrow(ForbiddenException);
  });

  it('routes V3 REINSTATED certificate revocation to BlockchainV3Service and V2 to BlockchainService', async () => {
    const { service, prisma, v2, v3 } = makeService();
    prisma.certificate.findFirst.mockResolvedValueOnce({
      id: 'c-v3',
      certificateId: 'CERT-V3-1',
      institutionId: 'inst-1',
      studentId: 'stu-1',
      status: CertificateStatus.REINSTATED,
      contractVersion: BlockchainContractVersion.V3,
      transactions: [],
    });
    const resV3 = await service.revoke('CERT-V3-1', 'Academic misconduct', instAdmin);
    expect(resV3.txHash).toBe('0xv3revoke');
    expect(v3.revokeCredential).toHaveBeenCalledWith('CERT-V3-1', 'Academic misconduct');
    expect(v2.revokeCertificate).not.toHaveBeenCalled();

    prisma.certificate.findFirst.mockResolvedValueOnce({
      id: 'c-v2',
      certificateId: 'CERT-V2-1',
      institutionId: 'inst-1',
      studentId: 'stu-1',
      status: CertificateStatus.ACTIVE,
      contractVersion: BlockchainContractVersion.V2,
      transactions: [],
    });
    const resV2 = await service.revoke('CERT-V2-1', 'Duplicate', instAdmin);
    expect(resV2.txHash).toBe('0xv2revoke');
    expect(v2.revokeCertificate).toHaveBeenCalledWith('CERT-V2-1', 'Duplicate');
  });
});

