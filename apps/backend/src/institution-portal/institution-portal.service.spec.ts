import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole, WorkflowApprovalStatus } from '@prisma/client';
import { InstitutionPortalService } from './institution-portal.service';
import { ApprovalDecision } from './dto/institution-portal.dto';

describe('InstitutionPortalService', () => {
  const makeService = () => {
    const prisma: any = {
      department: { findUnique: jest.fn(), delete: jest.fn(), create: jest.fn() },
      student: { count: jest.fn() },
      certificateApprovalRequest: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      institutionApiKey: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    };
    const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
    const notifications: any = {
      notifyUser: jest.fn().mockResolvedValue(undefined),
      notifyRole: jest.fn().mockResolvedValue(undefined),
    };
    return { service: new InstitutionPortalService(prisma, audit, notifications), prisma };
  };

  const instAdmin: any = {
    id: 'u-adm',
    email: 'a@edu',
    role: UserRole.INSTITUTION_ADMIN,
    institutionId: 'inst-1',
    isActive: true,
  };
  const issuerUser: any = {
    id: 'u-iss',
    email: 'i@edu',
    role: UserRole.AUTHORIZED_ISSUER,
    institutionId: 'inst-1',
    isActive: true,
  };

  it('prevents deleting a department referenced by existing students', async () => {
    const { service, prisma } = makeService();
    prisma.department.findUnique.mockResolvedValue({
      id: 'd-1',
      institutionId: 'inst-1',
      name: 'CSE',
      code: 'CSE',
      _count: { programs: 0 },
    });
    prisma.student.count.mockResolvedValue(3);

    await expect(service.deleteDepartment(instAdmin, 'd-1')).rejects.toThrow(BadRequestException);
  });

  it('enforces multi-level approval authorization (only INSTITUTION_ADMIN for final approval)', async () => {
    const { service } = makeService();
    await expect(
      service.adminReview(issuerUser, 'app-1', { decision: ApprovalDecision.APPROVE }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('stores only hashed API key and returns raw key once upon creation', async () => {
    const { service, prisma } = makeService();
    prisma.institutionApiKey.create.mockImplementation(async ({ data }: any) => ({
      id: 'k-1',
      name: data.name,
      keyPrefix: data.keyPrefix,
      scopes: data.scopes,
      rateLimitPerMin: data.rateLimitPerMin,
      createdAt: new Date(),
      _storedHash: data.keyHash,
    }));

    const res: any = await service.createApiKey(instAdmin, { name: 'ERP Sync' });
    expect(res.apiKey).toMatch(/^cc_live_/);
    expect(res._storedHash).not.toBe(res.apiKey);
    expect(res._storedHash).toHaveLength(64);
  });
});
