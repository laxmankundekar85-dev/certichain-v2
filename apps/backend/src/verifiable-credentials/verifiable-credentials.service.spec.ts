import { ForbiddenException } from '@nestjs/common';
import { CertificateStatus, UserRole } from '@prisma/client';
import { VerifiableCredentialsService } from './verifiable-credentials.service';

describe('VerifiableCredentialsService', () => {
  const studentUser = {
    id: 'u-stu-1',
    email: 'stu1@tech.edu',
    name: 'Aarav',
    role: UserRole.STUDENT,
    studentId: 'stu-1',
    institutionId: 'inst-1',
  };

  const makeService = () => {
    const prisma: any = {
      certificate: { findFirst: jest.fn(), findUnique: jest.fn() },
      credentialShareToken: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    };
    const config: any = {
      get: jest.fn((_k: string, d?: any) => d),
    };
    const audit: any = { log: jest.fn() };
    return {
      service: new VerifiableCredentialsService(prisma, config, audit),
      prisma,
    };
  };

  const baseCert = {
    id: 'db-1',
    certificateId: 'CERT-2026-0001',
    studentId: 'stu-1',
    institutionId: 'inst-1',
    courseName: 'B.Tech Computer Science',
    grade: 'A+',
    certificateType: 'DEGREE',
    certificateHash: 'a'.repeat(64),
    issueDate: new Date('2026-05-01T00:00:00Z'),
    expiresAt: null,
    status: CertificateStatus.ACTIVE,
    institution: { id: 'inst-1', name: 'Tech University' },
    student: { id: 'stu-1', studentNumber: 'STU001', user: { name: 'Aarav' } },
    credentialType: { name: 'Degree Certificate' },
  };

  it('issues and verifies a W3C Verifiable Credential with Ed25519 proof and rejects tampering', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findFirst.mockResolvedValue(baseCert);
    prisma.certificate.findUnique.mockResolvedValue({ status: CertificateStatus.ACTIVE, expiresAt: null });

    const vc: any = await service.issueW3cCredential('CERT-2026-0001', studentUser as any);
    expect(vc.proof.type).toBe('DataIntegrityProof');
    expect(vc.proof.cryptosuite).toBe('eddsa-jcs-2022');

    // Verify DID document publishes only public JWK (never private key 'd')
    const didDoc = service.getDidDocument();
    expect((didDoc.verificationMethod[0].publicKeyJwk as any).d).toBeUndefined();

    const verified = await service.verifyW3cCredential(vc);
    expect(verified.valid).toBe(true);

    // Tamper with grade
    const tampered = {
      ...vc,
      credentialSubject: { ...vc.credentialSubject, grade: 'F' },
    };
    const tamperedResult = await service.verifyW3cCredential(tampered);
    expect(tamperedResult.valid).toBe(false);
  });

  it('creates and verifies SD-JWT selective disclosure hiding undisclosed claims', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findFirst.mockResolvedValue(baseCert);
    prisma.certificate.findUnique.mockResolvedValue({ status: CertificateStatus.ACTIVE, expiresAt: null });
    prisma.credentialShareToken.create.mockResolvedValue({ id: 'share-1' });

    const share = await service.createSelectiveDisclosureShare(
      {
        certificateId: 'CERT-2026-0001',
        disclosedFields: ['studentName', 'courseName'],
      },
      studentUser as any,
    );

    const verified: any = await service.verifySdJwtPresentation(share.sdJwtPresentation);
    expect(verified.valid).toBe(true);
    expect(verified.disclosedClaims.studentName).toBe('Aarav');
    expect(verified.disclosedClaims.courseName).toBe('B.Tech Computer Science');
    expect(verified.disclosedClaims.grade).toBeUndefined();
    expect(verified.hiddenClaimsCount).toBe(8);

    // Negative security test: duplicated disclosure must be rejected
    const parts = share.sdJwtPresentation.split('~').filter(Boolean);
    const duplicated = `${parts[0]}~${parts[1]}~${parts[1]}~`;
    const dupRes = await service.verifySdJwtPresentation(duplicated);
    expect(dupRes.valid).toBe(false);
    expect(dupRes.reason).toContain('Duplicate disclosure');
  });

  it('blocks students from exporting another student credential', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findFirst.mockResolvedValue({ ...baseCert, studentId: 'other-student' });

    await expect(service.issueW3cCredential('CERT-2026-0001', studentUser as any)).rejects.toThrow(
      ForbiddenException,
    );
  });
});

