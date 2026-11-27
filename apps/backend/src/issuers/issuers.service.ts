import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApprovalStatus,
  InvitationStatus,
  IssuerStatus,
  UserRole,
  WalletAuthStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { verifyMessage } from 'ethers';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import {
  AcceptInvitationDto,
  AssignIssuerPermissionsDto,
  CreateIssuerDto,
  InviteIssuerDto,
  UpdateIssuerDto,
} from './dto/issuer.dto';

@Injectable()
export class IssuersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly blockchain: BlockchainService,
    private readonly config: ConfigService,
  ) {}

  async listIssuers(user: AuthUser) {
    const where =
      user.role === UserRole.SUPER_ADMIN
        ? undefined
        : user.role === UserRole.INSTITUTION_ADMIN
          ? { institutionId: user.institutionId }
          : { userId: user.id };

    return this.prisma.issuer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        institution: { select: { id: true, name: true } },
        permissions: {
          include: {
            credentialType: { select: { id: true, code: true, name: true } },
          },
        },
        _count: { select: { issuedCredentials: true, batches: true } },
      },
    });
  }

  async getMyProfile(user: AuthUser) {
    const issuer = await this.prisma.issuer.findUnique({
      where: { userId: user.id },
      include: {
        institution: { select: { id: true, name: true, walletAddress: true } },
        permissions: {
          include: {
            credentialType: { select: { id: true, code: true, name: true } },
          },
        },
        walletHistory: { orderBy: { createdAt: 'desc' }, take: 10 },
        _count: { select: { issuedCredentials: true, batches: true } },
      },
    });
    if (!issuer) throw new NotFoundException('Issuer profile not found');
    return issuer;
  }

  async getIssuer(id: string, user: AuthUser) {
    const issuer = await this.prisma.issuer.findUnique({
      where: { id },
      include: {
        institution: { select: { id: true, name: true } },
        permissions: {
          include: {
            credentialType: { select: { id: true, code: true, name: true } },
          },
        },
        walletHistory: { orderBy: { createdAt: 'desc' } },
        _count: { select: { issuedCredentials: true, batches: true } },
      },
    });
    if (!issuer) throw new NotFoundException('Issuer not found');
    this.assertIssuerReadAccess(issuer, user);
    return issuer;
  }

  async createIssuer(dto: CreateIssuerDto, admin: AuthUser) {
    const institutionId = this.requireInstitutionAdmin(admin);
    const email = dto.officialEmail.toLowerCase();

    const existingIssuer = await this.prisma.issuer.findFirst({
      where: { institutionId, officialEmail: email },
    });
    if (existingIssuer) {
      throw new ConflictException('An issuer with this email already exists in your institution');
    }

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser && existingUser.role !== UserRole.AUTHORIZED_ISSUER) {
      throw new ConflictException('Email is already registered under another role');
    }

    const rawPassword = dto.password ?? randomBytes(12).toString('base64url');
    const passwordHash = await argon2.hash(rawPassword);

    const created = await this.prisma.$transaction(async tx => {
      const user =
        existingUser ??
        (await tx.user.create({
          data: {
            name: dto.officialName,
            email,
            passwordHash,
            role: UserRole.AUTHORIZED_ISSUER,
            isActive: true,
          },
        }));

      const issuer = await tx.issuer.create({
        data: {
          userId: user.id,
          institutionId,
          officialName: dto.officialName,
          officialEmail: email,
          designation: dto.designation,
          department: dto.department,
          status: IssuerStatus.ACTIVE,
          createdById: admin.id,
        },
      });

      if (dto.credentialTypeIds?.length) {
        await tx.issuerCredentialPermission.createMany({
          data: dto.credentialTypeIds.map(credentialTypeId => ({
            issuerId: issuer.id,
            credentialTypeId,
            canIssue: true,
            canRevoke: false,
          })),
          skipDuplicates: true,
        });
      }

      return tx.issuer.findUnique({
        where: { id: issuer.id },
        include: {
          permissions: {
            include: { credentialType: { select: { id: true, code: true, name: true } } },
          },
        },
      });
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_CREATED',
      entityType: 'Issuer',
      entityId: created!.id,
      metadata: { email, institutionId },
    });

    return created;
  }

  async updateIssuer(id: string, dto: UpdateIssuerDto, admin: AuthUser) {
    const issuer = await this.findInstitutionIssuerOrThrow(id, admin);
    const updated = await this.prisma.issuer.update({
      where: { id: issuer.id },
      data: {
        officialName: dto.officialName ?? issuer.officialName,
        designation: dto.designation !== undefined ? dto.designation : issuer.designation,
        department: dto.department !== undefined ? dto.department : issuer.department,
      },
      include: {
        permissions: {
          include: { credentialType: { select: { id: true, code: true, name: true } } },
        },
      },
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_UPDATED',
      entityType: 'Issuer',
      entityId: id,
    });

    return updated;
  }

  async assignPermissions(id: string, dto: AssignIssuerPermissionsDto, admin: AuthUser) {
    const issuer = await this.findInstitutionIssuerOrThrow(id, admin);

    await this.prisma.$transaction(async tx => {
      await tx.issuerCredentialPermission.deleteMany({ where: { issuerId: issuer.id } });
      if (dto.permissions.length > 0) {
        await tx.issuerCredentialPermission.createMany({
          data: dto.permissions.map(p => ({
            issuerId: issuer.id,
            credentialTypeId: p.credentialTypeId,
            canIssue: p.canIssue,
            canRevoke: Boolean(p.canRevoke),
          })),
        });
      }
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_PERMISSIONS_UPDATED',
      entityType: 'Issuer',
      entityId: issuer.id,
      metadata: { count: dto.permissions.length },
    });

    return this.getIssuer(issuer.id, admin);
  }

  async activateIssuer(id: string, admin: AuthUser) {
    const issuer = await this.findInstitutionIssuerOrThrow(id, admin);
    if (issuer.status === IssuerStatus.REVOKED) {
      throw new BadRequestException('Revoked issuers cannot be activated');
    }

    const updated = await this.prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: issuer.userId }, data: { isActive: true } });
      return tx.issuer.update({
        where: { id: issuer.id },
        data: { status: IssuerStatus.ACTIVE },
      });
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_ACTIVATED',
      entityType: 'Issuer',
      entityId: issuer.id,
    });

    return updated;
  }

  async suspendIssuer(id: string, reason: string, admin: AuthUser) {
    const issuer = await this.findInstitutionIssuerOrThrow(id, admin);
    if (issuer.status === IssuerStatus.REVOKED) {
      throw new BadRequestException('Revoked issuers cannot be suspended');
    }

    const updated = await this.prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: issuer.userId }, data: { isActive: false } });
      return tx.issuer.update({
        where: { id: issuer.id },
        data: { status: IssuerStatus.SUSPENDED },
      });
    });

    await this.notifications.send({
      recipientEmail: issuer.officialEmail,
      subject: 'CertiChain Issuer Authorization Suspended',
      message: `Your issuer account has been suspended. Reason: ${reason}`,
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_SUSPENDED',
      entityType: 'Issuer',
      entityId: issuer.id,
      metadata: { reason },
    });

    return updated;
  }

  async reactivateIssuer(id: string, reason: string, admin: AuthUser) {
    const issuer = await this.findInstitutionIssuerOrThrow(id, admin);
    if (issuer.status !== IssuerStatus.SUSPENDED) {
      throw new BadRequestException('Only suspended issuers can be reactivated');
    }

    const updated = await this.prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: issuer.userId }, data: { isActive: true } });
      return tx.issuer.update({
        where: { id: issuer.id },
        data: { status: IssuerStatus.ACTIVE },
      });
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_REACTIVATED',
      entityType: 'Issuer',
      entityId: issuer.id,
      metadata: { reason },
    });

    return updated;
  }

  async revokeIssuer(id: string, reason: string, admin: AuthUser) {
    const issuer = await this.findInstitutionIssuerOrThrow(id, admin);

    const updated = await this.prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: issuer.userId }, data: { isActive: false } });
      if (issuer.walletAddress) {
        await tx.issuerWalletHistory.create({
          data: {
            issuerId: issuer.id,
            walletAddress: issuer.walletAddress,
            action: 'REVOKED',
            status: WalletAuthStatus.REVOKED,
            actorUserId: admin.id,
            reason,
          },
        });
      }
      return tx.issuer.update({
        where: { id: issuer.id },
        data: {
          status: IssuerStatus.REVOKED,
          walletStatus: issuer.walletAddress ? WalletAuthStatus.REVOKED : issuer.walletStatus,
        },
      });
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_REVOKED',
      entityType: 'Issuer',
      entityId: issuer.id,
      metadata: { reason },
    });

    return updated;
  }

  async getIssuerHistory(id: string, user: AuthUser) {
    const issuer = await this.getIssuer(id, user);
    const [issuedCredentials, auditLogs] = await Promise.all([
      this.prisma.certificate.findMany({
        where: { issuedByIssuerId: issuer.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          certificateId: true,
          courseName: true,
          status: true,
          issueDate: true,
          createdAt: true,
          student: { select: { studentNumber: true, user: { select: { name: true } } } },
        },
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: 'Issuer', entityId: issuer.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    return {
      issuer,
      issuedCredentials,
      walletHistory: issuer.walletHistory,
      auditLogs,
    };
  }

  // ── Invitations ───────────────────────────────────────────────────────────

  async createInvitation(dto: InviteIssuerDto, admin: AuthUser) {
    const institutionId = this.requireInstitutionAdmin(admin);
    const email = dto.email.toLowerCase();

    const institution = await this.prisma.institution.findUnique({ where: { id: institutionId } });
    if (!institution || institution.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new ForbiddenException('Only approved institutions can invite issuers');
    }

    const existingIssuer = await this.prisma.issuer.findFirst({
      where: { institutionId, officialEmail: email, status: { not: IssuerStatus.REVOKED } },
    });
    if (existingIssuer) {
      throw new ConflictException('An active or suspended issuer with this email already exists');
    }

    const activeInvite = await this.prisma.issuerInvitation.findFirst({
      where: {
        institutionId,
        email,
        status: InvitationStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
    });
    if (activeInvite) {
      throw new ConflictException('An active invitation already exists for this email');
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = computeSha256Hex(Buffer.from(rawToken, 'utf-8'));
    const expiresAt = new Date(Date.now() + (dto.expiresInHours ?? 72) * 3600 * 1000);

    const invitation = await this.prisma.issuerInvitation.create({
      data: {
        institutionId,
        email,
        name: dto.name,
        designation: dto.designation,
        department: dto.department,
        tokenHash,
        status: InvitationStatus.PENDING,
        credentialTypeIds: dto.credentialTypeIds ?? [],
        expiresAt,
        invitedById: admin.id,
      },
    });

    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');
    const acceptUrl = `${frontendUrl.replace(/\/$/, '')}/invitations/accept?token=${rawToken}`;

    await this.notifications.send({
      recipientEmail: email,
      subject: `Issuer Invitation from ${institution.name}`,
      message: `You have been invited as an Authorized Issuer. Accept at: ${acceptUrl}`,
      metadata: { invitationId: invitation.id, expiresAt: expiresAt.toISOString() },
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_INVITATION_CREATED',
      entityType: 'IssuerInvitation',
      entityId: invitation.id,
      metadata: { email, institutionId },
    });

    return {
      ...invitation,
      // Returned once on creation so admin can share/copy link in dev/testing
      invitationLink: acceptUrl,
    };
  }

  async listInvitations(user: AuthUser) {
    const institutionId =
      user.role === UserRole.SUPER_ADMIN ? undefined : this.requireInstitutionAdmin(user);

    await this.prisma.issuerInvitation.updateMany({
      where: {
        status: InvitationStatus.PENDING,
        expiresAt: { lt: new Date() },
        ...(institutionId ? { institutionId } : {}),
      },
      data: { status: InvitationStatus.EXPIRED },
    });

    return this.prisma.issuerInvitation.findMany({
      where: institutionId ? { institutionId } : undefined,
      orderBy: { createdAt: 'desc' },
    });
  }

  async resendInvitation(invitationId: string, admin: AuthUser) {
    const institutionId = this.requireInstitutionAdmin(admin);
    const inv = await this.prisma.issuerInvitation.findUnique({ where: { id: invitationId } });
    if (!inv || inv.institutionId !== institutionId) {
      throw new NotFoundException('Invitation not found');
    }
    if (inv.status === InvitationStatus.ACCEPTED || inv.status === InvitationStatus.REVOKED) {
      throw new BadRequestException(`Cannot resend a ${inv.status} invitation`);
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = computeSha256Hex(Buffer.from(rawToken, 'utf-8'));
    const expiresAt = new Date(Date.now() + 72 * 3600 * 1000);

    const updated = await this.prisma.issuerInvitation.update({
      where: { id: inv.id },
      data: { tokenHash, status: InvitationStatus.PENDING, expiresAt },
    });

    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');
    const acceptUrl = `${frontendUrl.replace(/\/$/, '')}/invitations/accept?token=${rawToken}`;

    await this.notifications.send({
      recipientEmail: inv.email,
      subject: 'CertiChain Issuer Invitation (Resent)',
      message: `Accept your issuer invitation at: ${acceptUrl}`,
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_INVITATION_RESENT',
      entityType: 'IssuerInvitation',
      entityId: inv.id,
    });

    return { ...updated, invitationLink: acceptUrl };
  }

  async revokeInvitation(invitationId: string, admin: AuthUser) {
    const institutionId = this.requireInstitutionAdmin(admin);
    const inv = await this.prisma.issuerInvitation.findUnique({ where: { id: invitationId } });
    if (!inv || inv.institutionId !== institutionId) {
      throw new NotFoundException('Invitation not found');
    }
    if (inv.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(`Invitation is already ${inv.status}`);
    }

    const updated = await this.prisma.issuerInvitation.update({
      where: { id: inv.id },
      data: { status: InvitationStatus.REVOKED, revokedAt: new Date() },
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: 'ISSUER_INVITATION_REVOKED',
      entityType: 'IssuerInvitation',
      entityId: inv.id,
    });

    return updated;
  }

  async acceptInvitation(dto: AcceptInvitationDto) {
    const tokenHash = computeSha256Hex(Buffer.from(dto.token.trim(), 'utf-8'));
    const inv = await this.prisma.issuerInvitation.findUnique({
      where: { tokenHash },
      include: { institution: { select: { id: true, name: true } } },
    });

    if (!inv) {
      throw new NotFoundException('Invalid invitation token');
    }
    if (inv.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(`Invitation has already been ${inv.status.toLowerCase()}`);
    }
    if (inv.expiresAt < new Date()) {
      await this.prisma.issuerInvitation.update({
        where: { id: inv.id },
        data: { status: InvitationStatus.EXPIRED },
      });
      throw new BadRequestException('Invitation token has expired');
    }

    const existingUser = await this.prisma.user.findUnique({ where: { email: inv.email } });
    if (!existingUser && !dto.password) {
      throw new BadRequestException('Password is required to create your issuer account');
    }
    if (existingUser && existingUser.role !== UserRole.AUTHORIZED_ISSUER) {
      throw new ConflictException('Email is already associated with a non-issuer account');
    }

    const passwordHash = dto.password ? await argon2.hash(dto.password) : undefined;
    const typeIds = Array.isArray(inv.credentialTypeIds)
      ? (inv.credentialTypeIds as string[])
      : [];

    const result = await this.prisma.$transaction(async tx => {
      const user =
        existingUser ??
        (await tx.user.create({
          data: {
            name: dto.name ?? inv.name,
            email: inv.email,
            passwordHash: passwordHash!,
            role: UserRole.AUTHORIZED_ISSUER,
            isActive: true,
          },
        }));

      const issuer = await tx.issuer.create({
        data: {
          userId: user.id,
          institutionId: inv.institutionId,
          officialName: dto.name ?? inv.name,
          officialEmail: inv.email,
          designation: inv.designation,
          department: inv.department,
          status: IssuerStatus.ACTIVE,
          createdById: inv.invitedById,
        },
      });

      if (typeIds.length > 0) {
        await tx.issuerCredentialPermission.createMany({
          data: typeIds.map(credentialTypeId => ({
            issuerId: issuer.id,
            credentialTypeId,
            canIssue: true,
            canRevoke: false,
          })),
          skipDuplicates: true,
        });
      }

      await tx.issuerInvitation.update({
        where: { id: inv.id },
        data: {
          status: InvitationStatus.ACCEPTED,
          acceptedAt: new Date(),
          acceptedByUserId: user.id,
        },
      });

      return { user, issuer };
    });

    await this.notifications.send({
      recipientEmail: inv.email,
      subject: `Welcome to ${inv.institution.name} on CertiChain`,
      message: 'Your Authorized Issuer account is now active. You may sign in to issue credentials.',
    });

    await this.audit.log({
      actorUserId: result.user.id,
      action: 'ISSUER_INVITATION_ACCEPTED',
      entityType: 'IssuerInvitation',
      entityId: inv.id,
      metadata: { issuerId: result.issuer.id, institutionId: inv.institutionId },
    });

    return {
      issuerId: result.issuer.id,
      email: inv.email,
      institutionName: inv.institution.name,
      status: result.issuer.status,
    };
  }

  // ── Wallet Management (Ethers.js v6) ──────────────────────────────────────

  async requestWalletChallenge(issuerId: string, walletAddress: string, user: AuthUser) {
    const issuer = await this.findWalletManageableIssuer(issuerId, user);
    const normalized = walletAddress.toLowerCase();
    const nonce = randomBytes(16).toString('hex');
    const challenge = `CertiChain Issuer Wallet Verification\nIssuer: ${issuer.id}\nWallet: ${normalized}\nNonce: ${nonce}`;
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await this.prisma.$transaction([
      this.prisma.issuer.update({
        where: { id: issuer.id },
        data: {
          walletAddress: normalized,
          walletStatus: WalletAuthStatus.PENDING_VERIFICATION,
          walletChallenge: challenge,
          walletChallengeExpiresAt: expiresAt,
        },
      }),
      this.prisma.issuerWalletHistory.create({
        data: {
          issuerId: issuer.id,
          walletAddress: normalized,
          action: issuer.walletAddress ? 'CHANGED' : 'LINKED',
          status: WalletAuthStatus.PENDING_VERIFICATION,
          actorUserId: user.id,
        },
      }),
    ]);

    return { challenge, expiresAt: expiresAt.toISOString(), walletAddress: normalized };
  }

  async verifyWalletOwnership(
    issuerId: string,
    walletAddress: string,
    signature: string,
    user: AuthUser,
  ) {
    const issuer = await this.findWalletManageableIssuer(issuerId, user);
    if (!issuer.walletChallenge || !issuer.walletChallengeExpiresAt) {
      throw new BadRequestException('No pending wallet verification challenge');
    }
    if (issuer.walletChallengeExpiresAt < new Date()) {
      throw new BadRequestException('Wallet verification challenge expired');
    }
    const normalized = walletAddress.toLowerCase();
    if (issuer.walletAddress?.toLowerCase() !== normalized) {
      throw new BadRequestException('Wallet address does not match active challenge');
    }

    let recovered: string;
    try {
      recovered = verifyMessage(issuer.walletChallenge, signature).toLowerCase();
    } catch {
      throw new BadRequestException('Invalid wallet signature format');
    }

    if (recovered !== normalized) {
      throw new ForbiddenException('Signature does not match the claimed wallet address');
    }

    let onChainAuthorized = false;
    try {
      if (this.blockchain.isConfigured()) {
        onChainAuthorized = await this.blockchain.isAuthorizedIssuer(normalized);
      }
    } catch {
      onChainAuthorized = false;
    }

    const updated = await this.prisma.$transaction(async tx => {
      const next = await tx.issuer.update({
        where: { id: issuer.id },
        data: {
          walletStatus: WalletAuthStatus.VERIFIED,
          walletVerifiedAt: new Date(),
          walletChallenge: null,
          walletChallengeExpiresAt: null,
        },
      });

      await tx.issuerWalletHistory.create({
        data: {
          issuerId: issuer.id,
          walletAddress: normalized,
          action: 'VERIFIED',
          status: WalletAuthStatus.VERIFIED,
          actorUserId: user.id,
        },
      });

      return next;
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'ISSUER_WALLET_VERIFIED',
      entityType: 'Issuer',
      entityId: issuer.id,
      metadata: { walletAddress: normalized, onChainAuthorized },
    });

    return { ...updated, onChainAuthorized };
  }

  async revokeWallet(issuerId: string, reason: string, user: AuthUser) {
    const issuer = await this.findWalletManageableIssuer(issuerId, user);
    if (!issuer.walletAddress) {
      throw new BadRequestException('Issuer does not have a linked wallet');
    }

    const prevWallet = issuer.walletAddress;
    const updated = await this.prisma.$transaction(async tx => {
      await tx.issuerWalletHistory.create({
        data: {
          issuerId: issuer.id,
          walletAddress: prevWallet,
          action: 'REVOKED',
          status: WalletAuthStatus.REVOKED,
          actorUserId: user.id,
          reason,
        },
      });
      return tx.issuer.update({
        where: { id: issuer.id },
        data: {
          walletAddress: null,
          walletStatus: WalletAuthStatus.REVOKED,
          walletChallenge: null,
          walletChallengeExpiresAt: null,
        },
      });
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'ISSUER_WALLET_REVOKED',
      entityType: 'Issuer',
      entityId: issuer.id,
      metadata: { previousWallet: prevWallet, reason },
    });

    return updated;
  }

  /**
   * Verifies that an AUTHORIZED_ISSUER is ACTIVE and has canIssue permission
   * for `credentialTypeId`. Returns the issuer's DB ID if caller is an issuer.
   */
  async assertCanIssueCredentialType(
    user: AuthUser,
    credentialTypeId: string,
  ): Promise<string | undefined> {
    if (user.role === UserRole.INSTITUTION_ADMIN) {
      return undefined;
    }
    if (user.role !== UserRole.AUTHORIZED_ISSUER) {
      throw new ForbiddenException('Not authorized to issue credentials');
    }

    const issuer = await this.prisma.issuer.findUnique({
      where: { userId: user.id },
      include: { permissions: true },
    });
    if (!issuer || issuer.status !== IssuerStatus.ACTIVE) {
      throw new ForbiddenException('Issuer account is not active');
    }
    const allowed = issuer.permissions.some(
      p => p.credentialTypeId === credentialTypeId && p.canIssue,
    );
    if (!allowed) {
      throw new ForbiddenException('Issuer does not have permission for this credential type');
    }
    return issuer.id;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private requireInstitutionAdmin(user: AuthUser): string {
    if (user.role !== UserRole.INSTITUTION_ADMIN || !user.institutionId) {
      throw new ForbiddenException('Institution Admin role with institution association required');
    }
    return user.institutionId;
  }

  private async findInstitutionIssuerOrThrow(id: string, admin: AuthUser) {
    const institutionId = this.requireInstitutionAdmin(admin);
    const issuer = await this.prisma.issuer.findUnique({ where: { id } });
    if (!issuer) throw new NotFoundException('Issuer not found');
    if (issuer.institutionId !== institutionId) {
      throw new ForbiddenException('Cannot manage another institution issuer');
    }
    return issuer;
  }

  private async findWalletManageableIssuer(issuerId: string, user: AuthUser) {
    const issuer = await this.prisma.issuer.findUnique({ where: { id: issuerId } });
    if (!issuer) throw new NotFoundException('Issuer not found');
    if (user.role === UserRole.INSTITUTION_ADMIN && issuer.institutionId === user.institutionId) {
      return issuer;
    }
    if (user.role === UserRole.AUTHORIZED_ISSUER && issuer.userId === user.id) {
      return issuer;
    }
    throw new ForbiddenException('Not authorized to manage this issuer wallet');
  }

  private assertIssuerReadAccess(issuer: { institutionId: string; userId: string }, user: AuthUser) {
    if (user.role === UserRole.SUPER_ADMIN) return;
    if (user.role === UserRole.INSTITUTION_ADMIN && issuer.institutionId === user.institutionId) return;
    if (user.role === UserRole.AUTHORIZED_ISSUER && issuer.userId === user.id) return;
    throw new ForbiddenException('Access denied to this issuer');
  }
}

