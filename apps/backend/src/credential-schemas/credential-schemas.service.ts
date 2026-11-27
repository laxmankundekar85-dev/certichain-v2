import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { AuthUser, SchemaFieldDefinition } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCredentialSchemaDto, UpdateCredentialSchemaDto } from './dto/credential-schema.dto';
import {
  validateCredentialPayloadAgainstSchema,
  validateSchemaFieldDefinitions,
} from './schema-validator.util';

@Injectable()
export class CredentialSchemasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(user: AuthUser) {
    return this.prisma.credentialSchema.findMany({
      where:
        user.role === UserRole.SUPER_ADMIN
          ? undefined
          : {
              isActive: true,
              OR: [
                { institutionId: null },
                ...(user.institutionId ? [{ institutionId: user.institutionId }] : []),
              ],
            },
      orderBy: { createdAt: 'desc' },
      include: {
        credentialType: { select: { id: true, code: true, name: true } },
        versions: { orderBy: { version: 'desc' }, take: 1 },
      },
    });
  }

  async findOne(id: string, user: AuthUser) {
    const schema = await this.prisma.credentialSchema.findUnique({
      where: { id },
      include: {
        credentialType: { select: { id: true, code: true, name: true } },
        versions: { orderBy: { version: 'desc' } },
      },
    });

    if (!schema) throw new NotFoundException('Credential schema not found');
    if (
      user.role !== UserRole.SUPER_ADMIN &&
      schema.institutionId &&
      schema.institutionId !== user.institutionId
    ) {
      throw new ForbiddenException('Access denied to another institution schema');
    }

    return schema;
  }

  async create(dto: CreateCredentialSchemaDto, user: AuthUser) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    if (!isSuperAdmin && !user.institutionId) {
      throw new ForbiddenException('Institution association required');
    }

    const type = await this.prisma.credentialTypeDefinition.findUnique({
      where: { id: dto.credentialTypeId },
    });
    if (!type) throw new NotFoundException('Credential type not found');

    const validatedFields = validateSchemaFieldDefinitions(dto.fields);

    const created = await this.prisma.$transaction(async tx => {
      const schema = await tx.credentialSchema.create({
        data: {
          name: dto.name,
          description: dto.description,
          credentialTypeId: dto.credentialTypeId,
          institutionId: isSuperAdmin ? null : user.institutionId!,
          currentVersion: 1,
          createdById: user.id,
        },
      });

      await tx.credentialSchemaVersion.create({
        data: {
          schemaId: schema.id,
          version: 1,
          fields: validatedFields as unknown as Prisma.InputJsonValue,
          isPublished: true,
          createdById: user.id,
        },
      });

      return tx.credentialSchema.findUnique({
        where: { id: schema.id },
        include: {
          credentialType: { select: { id: true, code: true, name: true } },
          versions: { orderBy: { version: 'desc' } },
        },
      });
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'CREDENTIAL_SCHEMA_CREATED',
      entityType: 'CredentialSchema',
      entityId: created?.id,
    });

    return created;
  }

  async update(id: string, dto: UpdateCredentialSchemaDto, user: AuthUser) {
    const existing = await this.findOne(id, user);
    if (!existing.institutionId && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can update platform schemas');
    }

    const validatedFields =
      dto.fields !== undefined ? validateSchemaFieldDefinitions(dto.fields) : undefined;

    const updated = await this.prisma.$transaction(async tx => {
      const nextVersion = validatedFields ? existing.currentVersion + 1 : existing.currentVersion;

      if (validatedFields) {
        await tx.credentialSchemaVersion.create({
          data: {
            schemaId: id,
            version: nextVersion,
            fields: validatedFields as unknown as Prisma.InputJsonValue,
            isPublished: true,
            createdById: user.id,
          },
        });
      }

      return tx.credentialSchema.update({
        where: { id },
        data: {
          name: dto.name,
          description: dto.description,
          isActive: dto.isActive,
          currentVersion: nextVersion,
        },
        include: {
          credentialType: { select: { id: true, code: true, name: true } },
          versions: { orderBy: { version: 'desc' } },
        },
      });
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'CREDENTIAL_SCHEMA_UPDATED',
      entityType: 'CredentialSchema',
      entityId: id,
    });

    return updated;
  }

  async validateDataForSchema(
    schemaId: string,
    payload: Record<string, unknown>,
    user: AuthUser,
  ): Promise<{ schemaVersionId: string; validatedData: Record<string, unknown> }> {
    const schema = await this.findOne(schemaId, user);
    const latestVersion = schema.versions[0];
    if (!latestVersion) {
      throw new NotFoundException('Schema version not found');
    }

    const fields = latestVersion.fields as unknown as SchemaFieldDefinition[];
    const validatedData = validateCredentialPayloadAgainstSchema(fields, payload);
    return { schemaVersionId: latestVersion.id, validatedData };
  }
}

