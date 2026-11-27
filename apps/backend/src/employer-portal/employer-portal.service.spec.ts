import { ForbiddenException } from '@nestjs/common';
import { ConsentStatus, UserRole } from '@prisma/client';
import { EmployerPortalService } from './employer-portal.service';

describe('EmployerPortalService', () => {
  const employer = {
    id: 'emp-1',
    email: 'hr@acme.com',
    name: 'Acme HR',
    role: UserRole.EMPLOYER,
  };
  const student = {
    id: 'stu-u-1',
    email: 'stu@tech.edu',
    name: 'Aarav',
    role: UserRole.STUDENT,
    studentId: 'stu-1',
  };

  it('creates consent request, notifies student, and allows approval/denial with isolation', async () => {
    const prisma: any = {
      certificate: { findUnique: jest.fn() },
      employerVerificationRequest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    const notifications: any = { send: jest.fn() };
    const audit: any = { log: jest.fn() };
    const vcService: any = {
      createSelectiveDisclosureShare: jest.fn().mockResolvedValue({
        shareId: 'share-1',
        shareUrl: 'http://localhost:5173/share/tok',
        sdJwtPresentation: 'jwt~d1~',
      }),
    };

    const service = new EmployerPortalService(prisma, notifications, audit, vcService);

    prisma.certificate.findUnique.mockResolvedValue({
      certificateId: 'CERT-1',
      studentId: 'stu-1',
      student: { user: { email: 'stu@tech.edu', name: 'Aarav' } },
    });
    prisma.employerVerificationRequest.create.mockResolvedValue({
      id: 'req-1',
      employerOrg: 'Acme',
      certificateId: 'CERT-1',
      status: ConsentStatus.PENDING,
    });

    const req = await service.requestConsent(
      { certificateId: 'CERT-1', requestedFields: ['studentName'], employerOrg: 'Acme' },
      employer as any,
    );
    expect(req.status).toBe(ConsentStatus.PENDING);
    expect(notifications.send).toHaveBeenCalled();

    // Cross-student blocked
    prisma.employerVerificationRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      studentId: 'other-student',
      status: ConsentStatus.PENDING,
    });
    await expect(
      service.respondToConsent('req-1', { decision: 'APPROVED' }, student as any),
    ).rejects.toThrow(ForbiddenException);

    // Owner approves
    prisma.employerVerificationRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      studentId: 'stu-1',
      certificateId: 'CERT-1',
      employerEmail: 'hr@acme.com',
      requestedFields: ['studentName'],
      status: ConsentStatus.PENDING,
    });
    prisma.employerVerificationRequest.update.mockResolvedValue({
      id: 'req-1',
      status: ConsentStatus.APPROVED,
    });

    const approved = await service.respondToConsent('req-1', { decision: 'APPROVED' }, student as any);
    expect(approved.shareUrl).toContain('/share/tok');
  });
});

