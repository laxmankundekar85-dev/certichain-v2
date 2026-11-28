import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ApprovalStatus, InvitationStatus, UserRole } from '@prisma/client';
import { InstitutionsService } from './institutions.service';

describe('InstitutionsService — Admin Invitation Acceptance', () => {
  const makeService = () => {
    const prisma: any = {
      institutionAdminInvitation: { findUnique: jest.fn(), update: jest.fn() },
      user: { findUnique: jest.fn(), create: jest.fn() },
      institutionAdminMapping: { create: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
    const blockchain: any = { isConfigured: () => false, getSignerAddress: () => '0x0' };
    const notifications: any = { send: jest.fn().mockResolvedValue(undefined) };
    return { service: new InstitutionsService(prisma, audit, blockchain, notifications), prisma, audit };
  };

  it('rejects invalid or expired institution invitation tokens', async () => {
    const { service, prisma } = makeService();
    prisma.institutionAdminInvitation.findUnique.mockResolvedValue(null);

    await expect(
      service.acceptInvitation({ token: 'bad-token', password: 'StrongPassword123!' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects invitation acceptance if institution is not yet approved', async () => {
    const { service, prisma } = makeService();
    prisma.institutionAdminInvitation.findUnique.mockResolvedValue({
      id: 'inv-1',
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + 60_000),
      institution: { approvalStatus: ApprovalStatus.PENDING },
    });

    await expect(
      service.acceptInvitation({ token: 'valid-token', password: 'StrongPassword123!' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('activates institution admin account and marks invitation ACCEPTED', async () => {
    const { service, prisma, audit } = makeService();
    prisma.institutionAdminInvitation.findUnique.mockResolvedValue({
      id: 'inv-1',
      institutionId: 'inst-1',
      email: 'admin@newuni.edu',
      name: 'New Uni Admin',
      status: InvitationStatus.PENDING,
      expiresAt: new Date(Date.now() + 60_000),
      institution: { approvalStatus: ApprovalStatus.APPROVED },
    });
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'u-new',
      email: 'admin@newuni.edu',
      role: UserRole.INSTITUTION_ADMIN,
    });

    const res = await service.acceptInvitation({
      token: 'valid-token-1234',
      password: 'StrongPassword123!',
    });

    expect(res.message).toContain('activated');
    expect(prisma.institutionAdminMapping.create).toHaveBeenCalled();
    expect(prisma.institutionAdminInvitation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'inv-1' },
        data: expect.objectContaining({ status: InvitationStatus.ACCEPTED }),
      }),
    );
    expect(audit.log).toHaveBeenCalled();
  });
});
