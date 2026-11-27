import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApprovalStatus, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RegisterInstitutionDto } from './dto/register-institution.dto';
import { UpdateInstitutionDto } from './dto/update-institution.dto';

@Injectable()
export class InstitutionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly blockchainService: BlockchainService,
    private readonly notifications: NotificationsService,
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

    await this.auditService.log({
      actorUserId: superAdmin.id,
      action: 'INSTITUTION_APPROVED',
      entityType: 'Institution',
      entityId: id,
      metadata: { blockchainTxHash },
    });

    if (inst.adminMapping?.user.email) {
      await this.notifications.send({
        recipientEmail: inst.adminMapping.user.email,
        subject: 'CertiChain V2: Institution Approved',
        message: `${inst.name} has been approved and can now issue certificates.`,
      });
    }

    return { institution: updated, blockchainTxHash };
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

