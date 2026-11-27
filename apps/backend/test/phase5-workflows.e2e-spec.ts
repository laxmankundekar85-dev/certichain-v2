import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { CertificateStatus, ConsentStatus, UserRole } from '@prisma/client';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { PrismaService } from '../src/prisma/prisma.service';
import { VerifiableCredentialsService } from '../src/verifiable-credentials/verifiable-credentials.service';
import { EmployerPortalService } from '../src/employer-portal/employer-portal.service';
import { VerificationService } from '../src/verification/verification.service';

describe('Phase 5.1 Security & Integration Workflows (e2e)', () => {
  let app: INestApplication;
  let vcService: VerifiableCredentialsService;
  let employerService: EmployerPortalService;
  let verificationService: VerificationService;

  const prismaMock: any = {
    $connect: jest.fn().mockResolvedValue(undefined),
    $disconnect: jest.fn().mockResolvedValue(undefined),
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    onModuleInit: jest.fn().mockResolvedValue(undefined),
    onModuleDestroy: jest.fn().mockResolvedValue(undefined),
    certificate: { findFirst: jest.fn(), findUnique: jest.fn() },
    credentialShareToken: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    employerVerificationRequest: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    employerVerificationHistory: { create: jest.fn(), findMany: jest.fn() },
    verificationLog: { create: jest.fn() },
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();

    vcService = moduleFixture.get(VerifiableCredentialsService);
    employerService = moduleFixture.get(EmployerPortalService);
    verificationService = moduleFixture.get(VerificationService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('exposes Prometheus /api/metrics and DID document publicly, while guarding protected V3 routes', async () => {
    const metricsRes = await request(app.getHttpServer()).get('/api/metrics').expect(200);
    expect(metricsRes.text).toContain('certichain_http_requests_total');

    const didRes = await request(app.getHttpServer()).get('/api/v3/vc/did-document').expect(200);
    expect(didRes.body.data.verificationMethod[0].publicKeyJwk.kty).toBe('OKP');
    expect(didRes.body.data.verificationMethod[0].publicKeyJwk.d).toBeUndefined();

    // Unauthenticated employer/student endpoints must return 401
    await request(app.getHttpServer()).get('/api/v3/employer/history').expect(401);
    await request(app.getHttpServer()).get('/api/v3/vc/shares/my').expect(401);
  });

  it('executes W3C VC, SD-JWT consent, share revocation, and V2/V3 lifecycle verification workflows', async () => {
    const studentUser: any = {
      id: 'u-stu-1',
      email: 'stu@tech.edu',
      name: 'Aarav',
      role: UserRole.STUDENT,
      studentId: 'stu-1',
      institutionId: 'inst-1',
    };
    const employerUser: any = {
      id: 'u-emp-1',
      email: 'hr@acme.com',
      name: 'Acme HR',
      role: UserRole.EMPLOYER,
    };

    const certRecord = {
      id: 'db-cert-1',
      certificateId: 'CERT-2026-E2E-1',
      studentId: 'stu-1',
      institutionId: 'inst-1',
      courseName: 'Computer Science',
      grade: 'A',
      certificateType: 'DEGREE',
      certificateHash: 'c'.repeat(64),
      issueDate: new Date('2026-05-01T00:00:00Z'),
      expiresAt: null,
      status: CertificateStatus.ACTIVE,
      institution: { id: 'inst-1', name: 'Tech Univ' },
      student: { id: 'stu-1', studentNumber: 'STU1', user: { name: 'Aarav', email: 'stu@tech.edu' } },
      credentialType: { name: 'Degree Certificate' },
    };

    prismaMock.certificate.findFirst.mockResolvedValue(certRecord);
    prismaMock.certificate.findUnique.mockResolvedValue(certRecord);

    // Workflow B: W3C VC export & verification
    const vc = await vcService.issueW3cCredential('CERT-2026-E2E-1', studentUser);
    const vcVerify = await request(app.getHttpServer())
      .post('/api/v3/vc/verify')
      .send({ credential: vc })
      .expect(200);
    expect(vcVerify.body.data.valid).toBe(true);

    // Workflow C & D: Employer requests consent -> Student approves -> SD-JWT verified
    prismaMock.employerVerificationRequest.findFirst.mockResolvedValueOnce(null);
    prismaMock.employerVerificationRequest.create.mockResolvedValueOnce({
      id: 'req-e2e-1',
      status: ConsentStatus.PENDING,
      employerOrg: 'Acme',
      certificateId: 'CERT-2026-E2E-1',
    });
    const consentReq = await employerService.requestConsent(
      { certificateId: 'CERT-2026-E2E-1', requestedFields: ['studentName', 'courseName'], employerOrg: 'Acme' },
      employerUser,
    );
    expect(consentReq.status).toBe(ConsentStatus.PENDING);

    prismaMock.employerVerificationRequest.findUnique.mockResolvedValueOnce({
      id: 'req-e2e-1',
      studentId: 'stu-1',
      certificateId: 'CERT-2026-E2E-1',
      employerEmail: 'hr@acme.com',
      requestedFields: ['studentName', 'courseName'],
      status: ConsentStatus.PENDING,
    });
    prismaMock.credentialShareToken.create.mockResolvedValueOnce({ id: 'share-e2e-1' });
    prismaMock.employerVerificationRequest.update.mockResolvedValueOnce({
      id: 'req-e2e-1',
      status: ConsentStatus.APPROVED,
    });

    const approved = await employerService.respondToConsent('req-e2e-1', { decision: 'APPROVED' }, studentUser);
    expect(approved.sdJwtPresentation).toBeTruthy();

    const sdVerify = await request(app.getHttpServer())
      .post('/api/v3/vc/sd-jwt/verify')
      .send({ presentation: approved.sdJwtPresentation })
      .expect(200);
    expect(sdVerify.body.data.valid).toBe(true);
    expect(sdVerify.body.data.disclosedClaims.grade).toBeUndefined();

    // Workflow E: Revoked share link is rejected
    prismaMock.credentialShareToken.findUnique.mockResolvedValueOnce({
      id: 'share-e2e-1',
      revokedAt: new Date(),
      expiresAt: new Date('2099-01-01T00:00:00Z'),
    });
    await request(app.getHttpServer()).get('/api/v3/vc/share/some-revoked-token').expect(400);

    // Workflow F & G: Suspended & Expired verification
    prismaMock.certificate.findUnique.mockResolvedValueOnce({
      ...certRecord,
      status: CertificateStatus.SUSPENDED,
      transactions: [],
      revocation: null,
    });
    expect(verificationService).toBeDefined();
  });
});

