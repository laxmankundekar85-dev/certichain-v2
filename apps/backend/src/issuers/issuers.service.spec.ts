import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { ApprovalStatus, InvitationStatus, IssuerStatus, UserRole, WalletAuthStatus } from '@prisma/client';
import { Wallet } from 'ethers';
import { IssuersService } from './issuers.service';
import { computeSha256Hex } from '../common/utils/sha256.util';

describe('IssuersService', () => {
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
      institution: { findUnique: jest.fn() },
      user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
      issuer: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      issuerCredentialPermission: { createMany: jest.fn(), deleteMany: jest.fn() },
      issuerInvitation: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      issuerWalletHistory: { create: jest.fn() },
      $transaction: jest.fn(async (arg: any) => {
        if (typeof arg === 'function') return arg(prisma);
        return Promise.all(arg);
      }),
    };
    const audit: any = { log: jest.fn() };
    const notifications: any = { send: jest.fn() };
    const blockchain: any = {
      isConfigured: jest.fn().mockReturnValue(false),
      isAuthorizedIssuer: jest.fn().mockResolvedValue(false),
    };
    const config: any = { get: jest.fn().mockReturnValue('http://localhost:5173') };

    const service = new IssuersService(prisma, audit, notifications, blockchain, config);
    return { service, prisma, audit, notifications };
  };

  it('creates an invitation storing only a SHA-256 tokenHash and prevents duplicate active invites', async () => {
    const { service, prisma, notifications } = makeService();
    prisma.institution.findUnique.mockResolvedValue({
      id: 'inst-1',
      name: 'Tech Univ',
      approvalStatus: ApprovalStatus.APPROVED,
    });
    prisma.issuer.findFirst.mockResolvedValue(null);
    prisma.issuerInvitation.findFirst.mockResolvedValueOnce(null);
    prisma.issuerInvitation.create.mockImplementation(async ({ data }: any) => ({
      id: 'inv-1',
      ...data,
    }));

    const res = await service.createInvitation(
      { email: 'issuer@tech.edu', name: 'Dr. Rao', credentialTypeIds: ['ct-1'] },
      instAdmin as any,
    );

    const rawToken = res.invitationLink.split('token=')[1];
    expect(rawToken).toBeDefined();
    expect(res.tokenHash).toBe(computeSha256Hex(Buffer.from(rawToken, 'utf-8')));
    expect(res.tokenHash).not.toBe(rawToken);
    expect(notifications.send).toHaveBeenCalled();

    // Duplicate active invite check
    prisma.issuerInvitation.findFirst.mockResolvedValueOnce({ id: 'inv-1', status: InvitationStatus.PENDING });
    await expect(
      service.createInvitation({ email: 'issuer@tech.edu', name: 'Dr. Rao' }, instAdmin as any),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects expired or already-accepted invitations and accepts valid single-use tokens', async () => {
    const { service, prisma } = makeService();

    // Expired
    prisma.issuerInvitation.findUnique.mockResolvedValueOnce({
      id: 'inv-exp',
      status: InvitationStatus.PENDING,
      expiresAt: new Date('2020-01-01T00:00:00Z'),
      institution: { id: 'inst-1', name: 'Tech Univ' },
    });
    await expect(service.acceptInvitation({ token: 'a'.repeat(32), password: 'Password123!' })).rejects.toThrow(
      BadRequestException,
    );

    // Already accepted (reuse prevention)
    prisma.issuerInvitation.findUnique.mockResolvedValueOnce({
      id: 'inv-used',
      status: InvitationStatus.ACCEPTED,
      expiresAt: new Date('2099-01-01T00:00:00Z'),
      institution: { id: 'inst-1', name: 'Tech Univ' },
    });
    await expect(service.acceptInvitation({ token: 'b'.repeat(32), password: 'Password123!' })).rejects.toThrow(
      BadRequestException,
    );

    // Valid acceptance
    prisma.issuerInvitation.findUnique.mockResolvedValueOnce({
      id: 'inv-ok',
      institutionId: 'inst-1',
      email: 'new@tech.edu',
      name: 'New Issuer',
      status: InvitationStatus.PENDING,
      expiresAt: new Date('2099-01-01T00:00:00Z'),
      credentialTypeIds: ['ct-1'],
      invitedById: 'admin-1',
      institution: { id: 'inst-1', name: 'Tech Univ' },
    });
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u-1', email: 'new@tech.edu', role: UserRole.AUTHORIZED_ISSUER });
    prisma.issuer.create.mockResolvedValue({ id: 'iss-1', status: IssuerStatus.ACTIVE });

    const accepted = await service.acceptInvitation({ token: 'c'.repeat(32), password: 'Password123!' });
    expect(accepted.issuerId).toBe('iss-1');
    expect(prisma.issuerInvitation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: InvitationStatus.ACCEPTED }),
      }),
    );
  });

  it('enforces institution isolation, suspension, and credential-type permissions', async () => {
    const { service, prisma } = makeService();
    prisma.issuer.findUnique.mockResolvedValue({
      id: 'iss-1',
      userId: 'u-iss-1',
      institutionId: 'inst-1',
      status: IssuerStatus.ACTIVE,
      officialEmail: 'iss@inst1.edu',
      permissions: [{ credentialTypeId: 'ct-degree', canIssue: true }],
    });

    await expect(service.suspendIssuer('iss-1', 'Cross-tenant', otherAdmin as any)).rejects.toThrow(
      ForbiddenException,
    );

    const issuerUser = {
      id: 'u-iss-1',
      email: 'iss@inst1.edu',
      name: 'Issuer',
      role: UserRole.AUTHORIZED_ISSUER,
      institutionId: 'inst-1',
    };
    const allowedId = await service.assertCanIssueCredentialType(issuerUser as any, 'ct-degree');
    expect(allowedId).toBe('iss-1');

    await expect(service.assertCanIssueCredentialType(issuerUser as any, 'ct-other')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('verifies issuer wallet ownership using Ethers.js v6 signed challenge', async () => {
    const { service, prisma } = makeService();
    const wallet = Wallet.createRandom();
    const challenge = `CertiChain Issuer Wallet Verification\nIssuer: iss-1\nWallet: ${wallet.address.toLowerCase()}\nNonce: 1234`;
    const signature = await wallet.signMessage(challenge);

    prisma.issuer.findUnique.mockResolvedValue({
      id: 'iss-1',
      userId: 'u-iss-1',
      institutionId: 'inst-1',
      walletAddress: wallet.address.toLowerCase(),
      walletStatus: WalletAuthStatus.PENDING_VERIFICATION,
      walletChallenge: challenge,
      walletChallengeExpiresAt: new Date(Date.now() + 60000),
    });
    prisma.issuer.update.mockResolvedValue({
      id: 'iss-1',
      walletStatus: WalletAuthStatus.VERIFIED,
    });

    const verified = await service.verifyWalletOwnership(
      'iss-1',
      wallet.address,
      signature,
      instAdmin as any,
    );
    expect(verified.walletStatus).toBe(WalletAuthStatus.VERIFIED);

    // Wrong signature fails
    const otherWallet = Wallet.createRandom();
    const badSig = await otherWallet.signMessage(challenge);
    await expect(
      service.verifyWalletOwnership('iss-1', wallet.address, badSig, instAdmin as any),
    ).rejects.toThrow(ForbiddenException);
  });
});

