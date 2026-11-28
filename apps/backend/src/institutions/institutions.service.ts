import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ApprovalStatus, InvitationStatus, Prisma, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { NotificationsService } from '../notifications/notifications.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { RegisterInstitutionDto } from './dto/register-institution.dto';
import { UpdateInstitutionDto } from './dto/update-institution.dto';
import {
  AcceptInstitutionInvitationDto,
  AdminCreateInstitutionDto,
} from './dto/admin-create-institution.dto';

@Injectable()
export class InstitutionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly blockchainService: BlockchainService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  async register(dto: RegisterInstitutionDto) {
    const [existingInst, existingAdmin] = await Promise.all([
      this.prisma.institution.findFirst({
        where: {
          OR: [
            { name: dto.name },
            { registrationNo: dto.registrationNo },
            { officialEmail: dto.officialEmail.toLowerCase() },
          ],
        },
      }),
      this.prisma.user.findUnique({ where: { email: dto.adminEmail.toLowerCase() } }),
    ]);

    if (existingInst) {
      throw new ConflictException(
        'An institution with this name, registration number, or official email already exists',
      );
    }
    if (existingAdmin) {
      throw new ConflictException('Admin email is already registered');
    }

    const passwordHash = await argon2.hash(dto.adminPassword);

    const result = await this.prisma.$transaction(async tx => {
      const institution = await tx.institution.create({
        data: {
          name: dto.name,
          registrationNo: dto.registrationNo,
          officialEmail: dto.officialEmail.toLowerCase(),
          address: dto.address,
          phone: dto.phone,
          website: dto.website,
          walletAddress: dto.walletAddress || this.blockchainService.getSignerAddress(),
          approvalStatus: ApprovalStatus.PENDING,
        },
      });

      const adminUser = await tx.user.create({
        data: {
          name: dto.adminName,
          email: dto.adminEmail.toLowerCase(),
          passwordHash,
          role: UserRole.INSTITUTION_ADMIN,
          isActive: false, // Activated upon Super Admin approval
        },
      });

      await tx.institutionAdminMapping.create({
        data: {
          userId: adminUser.id,
          institutionId: institution.id,
        },
      });

      return { institution, adminUser };
    });

    await this.auditService.log({
      actorUserId: result.adminUser.id,
      action: 'INSTITUTION_REGISTRATION_SUBMITTED',
      entityType: 'Institution',
      entityId: result.institution.id,
      metadata: { name: result.institution.name, registrationNo: result.institution.registrationNo },
    });

    return {
      institution: result.institution,
      message: 'Institution registration submitted and pending Super Admin approval.',
    };
  }

  /**
   * Super Admin creates an institution in PENDING status without creating an insecure default password.
   * An InstitutionAdminInvitation is prepared and activated upon explicit approval.
   */
  async adminCreate(dto: AdminCreateInstitutionDto, superAdmin: AuthUser) {
    const [existingInst, existingAdmin] = await Promise.all([
      this.prisma.institution.findFirst({
        where: {
          OR: [
            { name: dto.name.trim() },
            { registrationNo: dto.registrationNo.trim() },
            { officialEmail: dto.officialEmail.toLowerCase().trim() },
          ],
        },
      }),
      this.prisma.user.findUnique({ where: { email: dto.primaryAdminEmail.toLowerCase().trim() } }),
    ]);

    if (existingInst) {
      throw new ConflictException(
        'An institution with this name, registration number, or official email already exists',
      );
    }
    if (existingAdmin) {
      throw new ConflictException('Primary administrator email is already registered');
    }

    const placeholderHash = computeSha256Hex(randomBytes(32));
    const result = await this.prisma.$transaction(async tx => {
      const institution = await tx.institution.create({
        data: {
          name: dto.name.trim(),
          registrationNo: dto.registrationNo.trim(),
          officialEmail: dto.officialEmail.toLowerCase().trim(),
          institutionCode: dto.institutionCode?.trim() || null,
          institutionType: dto.institutionType?.trim() || null,
          phone: dto.phone?.trim() || null,
          country: dto.country?.trim() || null,
          state: dto.state?.trim() || null,
          city: dto.city?.trim() || null,
          website: dto.website?.trim() || null,
          address: dto.address?.trim() || null,
          logoUrl: dto.logoUrl?.trim() || null,
          verificationDocs: (dto.verificationDocs ?? []) as Prisma.InputJsonValue,
          walletAddress: dto.walletAddress?.trim() || this.blockchainService.getSignerAddress(),
          approvalStatus: ApprovalStatus.PENDING,
        },
      });

      const invitation = await tx.institutionAdminInvitation.create({
        data: {
          institutionId: institution.id,
          email: dto.primaryAdminEmail.toLowerCase().trim(),
          name: dto.primaryAdminName.trim(),
          tokenHash: placeholderHash,
          status: InvitationStatus.PENDING,
          expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
          invitedById: superAdmin.id,
        },
      });

      return { institution, invitation };
    });

    await this.auditService.log({
      actorUserId: superAdmin.id,
      action: 'INSTITUTION_ADMIN_CREATED',
      entityType: 'Institution',
      entityId: result.institution.id,
      metadata: {
        name: result.institution.name,
        registrationNo: result.institution.registrationNo,
        primaryAdminEmail: result.invitation.email,
      },
    });

    return {
      institution: result.institution,
      message: 'Institution created in PENDING status. Review and approve to issue admin invitation.',
    };
  }

  async getDetails(id: string) {
    const inst = await this.prisma.institution.findUnique({
      where: { id },
      include: {
        adminMapping: {
          include: { user: { select: { id: true, name: true, email: true, isActive: true } } },
        },
        adminInvitations: { orderBy: { createdAt: 'desc' }, take: 3 },
        _count: { select: { students: true, certificates: true, departments: true } },
      },
    });
    if (!inst) throw new NotFoundException('Institution not found');

    let onChainV3: Record<string, unknown> = { registered: false, status: 'NOT_REGISTERED' };
    if (this.blockchainV3?.isV3Configured()) {
      try {
        const data = await this.blockchainV3.getInstitution(inst.id);
        onChainV3 = {
          registered: true,
          statusCode: data.status,
          status: data.status === 2 ? 'APPROVED' : data.status === 3 ? 'SUSPENDED' : 'PENDING',
          adminWallet: data.adminWallet,
          approvedAt: data.approvedAt,
        };
      } catch {
        onChainV3 = { registered: false, status: 'NOT_REGISTERED' };
      }
    }

    const recentLogs = await this.prisma.auditLog.findMany({
      where: { entityType: 'Institution', entityId: id },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });

    return { institution: inst, onChainV3, recentLogs };
  }

  async acceptInvitation(dto: AcceptInstitutionInvitationDto) {
    const tokenHash = computeSha256Hex(Buffer.from(dto.token.trim(), 'utf-8'));
    const inv = await this.prisma.institutionAdminInvitation.findUnique({
      where: { tokenHash },
      include: { institution: true },
    });
    if (!inv || inv.status !== InvitationStatus.PENDING || inv.expiresAt < new Date()) {
      throw new BadRequestException('Invitation token is invalid or expired');
    }
    if (inv.institution.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new ForbiddenException('Institution must be approved before activating administrator account');
    }

    const existingUser = await this.prisma.user.findUnique({ where: { email: inv.email } });
    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await argon2.hash(dto.password);
    const createdUser = await this.prisma.$transaction(async tx => {
      const user = await tx.user.create({
        data: {
          name: inv.name,
          email: inv.email,
          passwordHash,
          role: UserRole.INSTITUTION_ADMIN,
          isActive: true,
        },
      });
      await tx.institutionAdminMapping.create({
        data: { userId: user.id, institutionId: inv.institutionId },
      });
      await tx.institutionAdminInvitation.update({
        where: { id: inv.id },
        data: { status: InvitationStatus.ACCEPTED, acceptedAt: new Date() },
      });
      return user;
    });

    await this.auditService.log({
      actorUserId: createdUser.id,
      action: 'INSTITUTION_ADMIN_INVITATION_ACCEPTED',
      entityType: 'Institution',
      entityId: inv.institutionId,
    });

    return { message: 'Administrator account activated. You may now sign in.' };
  }

  async findAll(status?: ApprovalStatus) {
    return this.prisma.institution.findMany({
      where: status ? { approvalStatus: status } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        adminMapping: {
          include: { user: { select: { id: true, name: true, email: true, isActive: true } } },
        },
        _count: { select: { students: true, certificates: true } },
      },
    });
  }

  async findOne(id: string, requester: AuthUser) {
    if (requester.role === UserRole.INSTITUTION_ADMIN && requester.institutionId !== id) {
      throw new ForbiddenException('You can only view your own institution');
    }

    const inst = await this.prisma.institution.findUnique({
      where: { id },
      include: {
        adminMapping: {
          include: { user: { select: { id: true, name: true, email: true, isActive: true } } },
        },
        _count: { select: { students: true, certificates: true } },
      },
    });

    if (!inst) throw new NotFoundException('Institution not found');
    return inst;
  }

  async update(id: string, dto: UpdateInstitutionDto, requester: AuthUser) {
    if (requester.role !== UserRole.SUPER_ADMIN && requester.institutionId !== id) {
      throw new ForbiddenException('You can only update your own institution');
    }

    const updated = await this.prisma.institution.update({
      where: { id },
      data: dto,
    });

    await this.auditService.log({
      actorUserId: requester.id,
      action: 'INSTITUTION_UPDATED',
      entityType: 'Institution',
      entityId: id,
    });

    return updated;
  }

  async approve(id: string, superAdmin: AuthUser) {
    const inst = await this.prisma.institution.findUnique({
      where: { id },
      include: { adminMapping: { include: { user: true } } },
    });

    if (!inst) throw new NotFoundException('Institution not found');
    if (inst.approvalStatus === ApprovalStatus.APPROVED) {
      throw new BadRequestException('Institution is already approved');
    }

    // Authorize on-chain if contract is configured
    let blockchainTxHash: string | null = null;
    if (this.blockchainService.isConfigured()) {
      blockchainTxHash = await this.blockchainService.ensureInstitutionAuthorized(
        inst.id,
        inst.name,
        inst.walletAddress,
      );
    }

    const updated = await this.prisma.$transaction(async tx => {
      const updatedInst = await tx.institution.update({
        where: { id },
        data: {
          approvalStatus: ApprovalStatus.APPROVED,
          approvedAt: new Date(),
          approvedById: superAdmin.id,
          rejectionReason: null,
        },
      });

      if (inst.adminMapping) {
        await tx.user.update({
          where: { id: inst.adminMapping.userId },
          data: { isActive: true },
        });
      }

      return updatedInst;
    });

    let invitationToken: string | null = null;
    const pendingInv = await this.prisma.institutionAdminInvitation.findFirst({
      where: { institutionId: id, status: InvitationStatus.PENDING },
      orderBy: { createdAt: 'desc' },
    });

    if (pendingInv) {
      invitationToken = randomBytes(24).toString('base64url');
      const tokenHash = computeSha256Hex(Buffer.from(invitationToken, 'utf-8'));
      await this.prisma.institutionAdminInvitation.update({
        where: { id: pendingInv.id },
        data: {
          tokenHash,
          expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
        },
      });
    }

    await this.auditService.log({
      actorUserId: superAdmin.id,
      action: 'INSTITUTION_APPROVED',
      entityType: 'Institution',
      entityId: id,
      metadata: { blockchainTxHash, invitationIssued: Boolean(invitationToken) },
    });

    const notifyEmail = inst.adminMapping?.user.email ?? pendingInv?.email;
    if (notifyEmail) {
      await this.notifications.send({
        recipientEmail: notifyEmail,
        subject: 'CertiChain V3: Institution Approved',
        message: invitationToken
          ? `${inst.name} has been approved. Complete your administrator account setup using your secure invitation link.`
          : `${inst.name} has been approved and can now issue certificates.`,
      });
    }

    return { institution: updated, blockchainTxHash, invitationToken };
  }

  async reject(id: string, reason: string, superAdmin: AuthUser) {
    const inst = await this.prisma.institution.findUnique({
      where: { id },
      include: { adminMapping: true },
    });
    if (!inst) throw new NotFoundException('Institution not found');

    const updated = await this.prisma.$transaction(async tx => {
      const updatedInst = await tx.institution.update({
        where: { id },
        data: {
          approvalStatus: ApprovalStatus.REJECTED,
          rejectionReason: reason,
        },
      });

      if (inst.adminMapping) {
        await tx.user.update({
          where: { id: inst.adminMapping.userId },
          data: { isActive: false },
        });
      }

      return updatedInst;
    });

    await this.auditService.log({
      actorUserId: superAdmin.id,
      action: 'INSTITUTION_REJECTED',
      entityType: 'Institution',
      entityId: id,
      metadata: { reason },
    });

    return updated;
  }

  async suspend(id: string, superAdmin: AuthUser) {
    const inst = await this.prisma.institution.findUnique({
      where: { id },
      include: { adminMapping: true },
    });
    if (!inst) throw new NotFoundException('Institution not found');

    const blockchainTxHash = await this.blockchainService.suspendInstitution(id);

    const updated = await this.prisma.$transaction(async tx => {
      const updatedInst = await tx.institution.update({
        where: { id },
        data: { approvalStatus: ApprovalStatus.SUSPENDED },
      });

      if (inst.adminMapping) {
        await tx.user.update({
          where: { id: inst.adminMapping.userId },
          data: { isActive: false },
        });
      }

      return updatedInst;
    });

    await this.auditService.log({
      actorUserId: superAdmin.id,
      action: 'INSTITUTION_SUSPENDED',
      entityType: 'Institution',
      entityId: id,
      metadata: { blockchainTxHash },
    });

    return { institution: updated, blockchainTxHash };
  }

  async reactivate(id: string, superAdmin: AuthUser) {
    const inst = await this.prisma.institution.findUnique({
      where: { id },
      include: { adminMapping: true },
    });
    if (!inst) throw new NotFoundException('Institution not found');
    if (inst.approvalStatus !== ApprovalStatus.SUSPENDED) {
      throw new BadRequestException('Only suspended institutions can be reactivated');
    }

    const blockchainTxHash = await this.blockchainService.reactivateInstitution(id);

    const updated = await this.prisma.$transaction(async tx => {
      const updatedInst = await tx.institution.update({
        where: { id },
        data: { approvalStatus: ApprovalStatus.APPROVED },
      });

      if (inst.adminMapping) {
        await tx.user.update({
          where: { id: inst.adminMapping.userId },
          data: { isActive: true },
        });
      }

      return updatedInst;
    });

    await this.auditService.log({
      actorUserId: superAdmin.id,
      action: 'INSTITUTION_REACTIVATED',
      entityType: 'Institution',
      entityId: id,
      metadata: { blockchainTxHash },
    });

    return { institution: updated, blockchainTxHash };
  }
}

