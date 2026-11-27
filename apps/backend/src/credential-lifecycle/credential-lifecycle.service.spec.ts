import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { CertificateStatus, UserRole } from '@prisma/client';
import { CredentialLifecycleService } from './credential-lifecycle.service';

describe('CredentialLifecycleService', () => {
  const instAdmin = {
    id: 'admin-1',
    email: 'admin@inst1.edu',
    name: 'Admin 1',
    role: UserRole.INSTITUTION_ADMIN,
    institutionId: 'inst-1',
  };

  const otherAdmin = {
    id: 'admin-2',
    email: 'admin@inst2.edu',
    name: 'Admin 2',
    role: UserRole.INSTITUTION_ADMIN,
    institutionId: 'inst-2',
  };

  const makeService = () => {
    const prisma: any = {
      certificate: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
      credentialStatusHistory: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn(async (arg: any) => {
        if (typeof arg === 'function') return arg(prisma);
        return Promise.all(arg);
      }),
    };
    const storage: any = {};
    const blockchain: any = {};
    const audit: any = { log: jest.fn() };
    const issuanceJobs: any = {};
    const pdfService: any = {};
    const qrService: any = {};
    const schemasService: any = {};
    const config: any = { get: jest.fn().mockReturnValue('test') };

    const service = new CredentialLifecycleService(
      prisma,
      storage,
      blockchain,
      audit,
      issuanceJobs,
      pdfService,
      qrService,
      schemasService,
      config,
    );
    return { service, prisma, audit };
  };

  it('suspends an ACTIVE credential and records CredentialStatusHistory', async () => {
    const { service, prisma, audit } = makeService();
    prisma.certificate.findFirst.mockResolvedValue({
      id: 'db-cert-1',
      certificateId: 'CERT-2026-0001',
      institutionId: 'inst-1',
      studentId: 'stu-1',
      status: CertificateStatus.ACTIVE,
    });
    prisma.certificate.update.mockResolvedValue({
      id: 'db-cert-1',
      status: CertificateStatus.SUSPENDED,
    });

    const res = await service.suspend('CERT-2026-0001', 'Pending grade audit', instAdmin as any);

    expect(res.status).toBe(CertificateStatus.SUSPENDED);
    expect(prisma.credentialStatusHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          previousStatus: CertificateStatus.ACTIVE,
          newStatus: CertificateStatus.SUSPENDED,
          reason: 'Pending grade audit',
        }),
      }),
    );
    expect(audit.log).toHaveBeenCalled();
  });

  it('reinstates a SUSPENDED credential and rejects invalid transitions from REVOKED', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findFirst.mockResolvedValueOnce({
      id: 'db-cert-1',
      certificateId: 'CERT-2026-0001',
      institutionId: 'inst-1',
      status: CertificateStatus.SUSPENDED,
    });
    prisma.certificate.update.mockResolvedValueOnce({
      id: 'db-cert-1',
      status: CertificateStatus.REINSTATED,
    });

    const res = await service.reinstate('CERT-2026-0001', 'Audit cleared', instAdmin as any);
    expect(res.status).toBe(CertificateStatus.REINSTATED);

    prisma.certificate.findFirst.mockResolvedValueOnce({
      id: 'db-cert-2',
      certificateId: 'CERT-2026-0002',
      institutionId: 'inst-1',
      status: CertificateStatus.REVOKED,
    });

    await expect(
      service.reinstate('CERT-2026-0002', 'Cannot reinstate revoked', instAdmin as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks another institution admin from suspending a credential', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findFirst.mockResolvedValue({
      id: 'db-cert-1',
      certificateId: 'CERT-2026-0001',
      institutionId: 'inst-1',
      status: CertificateStatus.ACTIVE,
    });

    await expect(
      service.suspend('CERT-2026-0001', 'Cross-tenant attempt', otherAdmin as any),
    ).rejects.toThrow(ForbiddenException);
  });

  it('expires stale credentials past expiresAt', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findMany.mockResolvedValue([
      { id: 'db-cert-1', institutionId: 'inst-1', status: CertificateStatus.ACTIVE },
      { id: 'db-cert-2', institutionId: 'inst-1', status: CertificateStatus.REINSTATED },
    ]);

    const count = await service.expireStaleCredentials();

    expect(count).toBe(2);
    expect(prisma.certificate.update).toHaveBeenCalledTimes(2);
    expect(prisma.credentialStatusHistory.create).toHaveBeenCalledTimes(2);
  });
});

