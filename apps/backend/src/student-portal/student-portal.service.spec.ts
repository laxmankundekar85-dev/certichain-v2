import { ForbiddenException } from '@nestjs/common';
import { CorrectionStatus, UserRole } from '@prisma/client';
import { StudentPortalService } from './student-portal.service';
import { CorrectionDecision } from './dto/student-portal.dto';

describe('StudentPortalService', () => {
  const makeService = () => {
    const prisma: any = {
      student: {
        findUnique: jest.fn(),
      },
      certificate: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      credentialCorrectionRequest: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      studentPortfolioShare: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
    const notifications: any = {
      notifyUser: jest.fn().mockResolvedValue(undefined),
      notifyRole: jest.fn().mockResolvedValue(undefined),
    };
    return { service: new StudentPortalService(prisma, audit, notifications), prisma, audit, notifications };
  };

  const studentUser: any = { id: 'u-stu', email: 's@edu', role: UserRole.STUDENT, isActive: true };
  const instAdmin: any = {
    id: 'u-adm',
    email: 'a@edu',
    role: UserRole.INSTITUTION_ADMIN,
    institutionId: 'inst-1',
    isActive: true,
  };

  it('prevents student from submitting correction request for another student certificate (IDOR)', async () => {
    const { service, prisma } = makeService();
    prisma.student.findUnique.mockResolvedValue({ id: 'stu-1', user: { name: 'Alice' }, institution: {} });
    prisma.certificate.findFirst.mockResolvedValue({
      id: 'c-1',
      certificateId: 'CERT-1',
      studentId: 'stu-OTHER',
      institutionId: 'inst-1',
    });

    await expect(
      service.createCorrectionRequest(studentUser, {
        certificateId: 'CERT-1',
        fieldName: 'courseName',
        currentValue: 'CS',
        requestedValue: 'CSE',
        reason: 'Typo in degree title',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows institution admin to approve correction request and notifies student', async () => {
    const { service, prisma, notifications, audit } = makeService();
    prisma.credentialCorrectionRequest.findUnique.mockResolvedValue({
      id: 'corr-1',
      certificateId: 'CERT-1',
      studentId: 'stu-1',
      institutionId: 'inst-1',
      fieldName: 'courseName',
      status: CorrectionStatus.PENDING,
    });
    prisma.credentialCorrectionRequest.update.mockResolvedValue({
      id: 'corr-1',
      status: CorrectionStatus.APPROVED,
    });
    prisma.student.findUnique.mockResolvedValue({
      id: 'stu-1',
      user: { id: 'u-stu', email: 's@edu' },
    });

    const res = await service.reviewCorrectionRequest(instAdmin, 'corr-1', {
      decision: CorrectionDecision.APPROVED,
      reviewerNotes: 'Verified against transcript',
    });

    expect(res.status).toBe(CorrectionStatus.APPROVED);
    expect(notifications.notifyUser).toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalled();
  });
});
