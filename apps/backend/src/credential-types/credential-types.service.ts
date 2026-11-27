import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCredentialTypeDto, UpdateCredentialTypeDto } from './dto/credential-type.dto';

export const SYSTEM_CREDENTIAL_TYPES = [
  { code: 'DEGREE', name: 'Degree Certificate', description: 'Undergraduate or postgraduate academic degree.' },
  { code: 'DIPLOMA', name: 'Diploma Certificate', description: 'Formal academic or technical diploma.' },
  { code: 'COURSE_COMPLETION', name: 'Course Completion Certificate', description: 'Completion of a structured course.' },
  { code: 'TRAINING', name: 'Training Certificate', description: 'Hands-on or industrial training credential.' },
  { code: 'INTERNSHIP', name: 'Internship Certificate', description: 'Verified internship completion record.' },
  { code: 'ACHIEVEMENT', name: 'Achievement Certificate', description: 'Merit, award, or competition recognition.' },
  { code: 'PROFESSIONAL_CERTIFICATION', name: 'Professional Certification', description: 'Industry or professional qualification.' },
  { code: 'ACADEMIC_TRANSCRIPT', name: 'Academic Transcript', description: 'Official academic grade/credit record.' },
  { code: 'PARTICIPATION', name: 'Participation Certificate', description: 'Workshop, seminar, or conference attendance.' },
  { code: 'RESEARCH_PROJECT', name: 'Research and Project Certificate', description: 'Research publication or capstone project.' },
  { code: 'SKILL_CREDENTIAL', name: 'Skill Credential', description: 'Verified competency or micro-credential.' },
  { code: 'CUSTOM', name: 'Custom Institution Credential', description: 'Institution-defined custom credential.' },
];

@Injectable()
export class CredentialTypesService implements OnModuleInit {
  private readonly logger = new Logger(CredentialTypesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      for (const item of SYSTEM_CREDENTIAL_TYPES) {
        await this.prisma.credentialTypeDefinition.upsert({
          where: { code: item.code },
          update: {},
          create: {
            code: item.code,
            name: item.name,
            description: item.description,
            isSystem: true,
            isActive: true,
          },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Skipping credential type bootstrap (DB unavailable): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async findAll(user: AuthUser) {
    if (user.role === UserRole.SUPER_ADMIN) {
      return this.prisma.credentialTypeDefinition.findMany({
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      });
    }

    return this.prisma.credentialTypeDefinition.findMany({
      where: {
        isActive: true,
        OR: [
          { institutionId: null },
          ...(user.institutionId ? [{ institutionId: user.institutionId }] : []),
        ],
      },
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
  }

  async findOne(id: string, user: AuthUser) {
    const type = await this.prisma.credentialTypeDefinition.findUnique({ where: { id } });
    if (!type) throw new NotFoundException('Credential type not found');

    if (
      user.role !== UserRole.SUPER_ADMIN &&
      type.institutionId &&
      type.institutionId !== user.institutionId
    ) {
      throw new ForbiddenException('Access denied to another institution credential type');
    }

    return type;
  }

  async create(dto: CreateCredentialTypeDto, user: AuthUser) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    if (!isSuperAdmin && !user.institutionId) {
      throw new ForbiddenException('Institution association required');
    }

    const code = isSuperAdmin
      ? dto.code
      : `${user.institutionId!.slice(0, 6).toUpperCase()}_${dto.code}`;

    const existing = await this.prisma.credentialTypeDefinition.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException(`Credential type code ${code} already exists`);
    }

    const created = await this.prisma.credentialTypeDefinition.create({
      data: {
        code,
        name: dto.name,
        description: dto.description,
        institutionId: isSuperAdmin ? null : user.institutionId!,
        isSystem: isSuperAdmin,
        defaultFields: (dto.defaultFields ?? []) as Prisma.InputJsonValue,
      },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'CREDENTIAL_TYPE_CREATED',
      entityType: 'CredentialType',
      entityId: created.id,
      metadata: { code: created.code, name: created.name },
    });

    return created;
  }

  async update(id: string, dto: UpdateCredentialTypeDto, user: AuthUser) {
    const existing = await this.findOne(id, user);
    if (existing.isSystem && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can modify platform credential types');
    }

    const updated = await this.prisma.credentialTypeDefinition.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        isActive: dto.isActive,
        ...(dto.defaultFields !== undefined
          ? { defaultFields: dto.defaultFields as Prisma.InputJsonValue }
          : {}),
      },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'CREDENTIAL_TYPE_UPDATED',
      entityType: 'CredentialType',
      entityId: id,
    });

    return updated;
  }
}

