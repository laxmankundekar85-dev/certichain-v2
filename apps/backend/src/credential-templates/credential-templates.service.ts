import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TemplateLayout, TemplateStatus, UserRole } from '@prisma/client';
import { AuthUser, SchemaFieldDefinition } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AuditService } from '../audit/audit.service';
import { PdfService } from '../certificates/pdf/pdf.service';
import { QrService } from '../certificates/qr/qr.service';
import { validateSchemaFieldDefinitions } from '../credential-schemas/schema-validator.util';
import { CreateTemplateDto, UpdateTemplateDto } from './dto/credential-template.dto';

@Injectable()
export class CredentialTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly pdfService: PdfService,
    private readonly qrService: QrService,
  ) {}

  async findAll(user: AuthUser) {
    return this.prisma.credentialTemplate.findMany({
      where:
        user.role === UserRole.SUPER_ADMIN
          ? undefined
          : {
              status: { not: TemplateStatus.ARCHIVED },
              OR: [
                { institutionId: null },
                ...(user.institutionId ? [{ institutionId: user.institutionId }] : []),
              ],
            },
      orderBy: { updatedAt: 'desc' },
      include: {
        credentialType: { select: { id: true, code: true, name: true } },
        versions: { orderBy: { version: 'desc' }, take: 1 },
      },
    });
  }

  async findOne(id: string, user: AuthUser) {
    const template = await this.prisma.credentialTemplate.findUnique({
      where: { id },
      include: {
        credentialType: { select: { id: true, code: true, name: true } },
        versions: { orderBy: { version: 'desc' } },
      },
    });

    if (!template) throw new NotFoundException('Template not found');
    if (
      user.role !== UserRole.SUPER_ADMIN &&
      template.institutionId &&
      template.institutionId !== user.institutionId
    ) {
      throw new ForbiddenException('Access denied to another institution template');
    }

    return template;
  }

  async create(dto: CreateTemplateDto, user: AuthUser) {
    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    if (!isSuperAdmin && !user.institutionId) {
      throw new ForbiddenException('Institution association required');
    }

    const type = await this.prisma.credentialTypeDefinition.findUnique({
      where: { id: dto.credentialTypeId },
    });
    if (!type) throw new NotFoundException('Credential type not found');

    const dynamicFields = dto.dynamicFields
      ? validateSchemaFieldDefinitions(dto.dynamicFields)
      : [];

    const created = await this.prisma.$transaction(async tx => {
      const template = await tx.credentialTemplate.create({
        data: {
          name: dto.name,
          description: dto.description,
          credentialTypeId: dto.credentialTypeId,
          schemaId: dto.schemaId ?? null,
          institutionId: isSuperAdmin ? null : user.institutionId!,
          status: TemplateStatus.DRAFT,
          currentVersion: 1,
          createdById: user.id,
        },
      });

      await tx.credentialTemplateVersion.create({
        data: {
          templateId: template.id,
          version: 1,
          layout: dto.layout ?? TemplateLayout.LANDSCAPE,
          primaryColor: dto.primaryColor ?? '#312e81',
          accentColor: dto.accentColor ?? '#4f46e5',
          footerText: dto.footerText ?? null,
          dynamicFields: dynamicFields as unknown as Prisma.InputJsonValue,
          isPublished: false,
          createdById: user.id,
        },
      });

      return tx.credentialTemplate.findUnique({
        where: { id: template.id },
        include: {
          credentialType: { select: { id: true, code: true, name: true } },
          versions: { orderBy: { version: 'desc' } },
        },
      });
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'TEMPLATE_CREATED',
      entityType: 'CredentialTemplate',
      entityId: created?.id,
    });

    return created;
  }

  /**
   * Preserves previously published/used versions permanently.
   * Editing a published template always creates a new version (currentVersion + 1).
   */
  async update(id: string, dto: UpdateTemplateDto, user: AuthUser) {
    const existing = await this.findOne(id, user);
    if (!existing.institutionId && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can modify platform templates');
    }

    const latest = existing.versions[0];
    if (!latest) throw new NotFoundException('Template version missing');

    const dynamicFields =
      dto.dynamicFields !== undefined
        ? validateSchemaFieldDefinitions(dto.dynamicFields)
        : (latest.dynamicFields as unknown as SchemaFieldDefinition[]);

    const issuedUsingLatest = await this.prisma.certificate.count({
      where: { templateVersionId: latest.id },
    });
    const mustForkVersion = latest.isPublished || issuedUsingLatest > 0;

    const updated = await this.prisma.$transaction(async tx => {
      let nextVersionNum = existing.currentVersion;
      let nextStatus = existing.status;

      if (mustForkVersion) {
        nextVersionNum = existing.currentVersion + 1;
        nextStatus = TemplateStatus.DRAFT;
        await tx.credentialTemplateVersion.create({
          data: {
            templateId: id,
            version: nextVersionNum,
            layout: dto.layout ?? latest.layout,
            primaryColor: dto.primaryColor ?? latest.primaryColor,
            accentColor: dto.accentColor ?? latest.accentColor,
            logoKey: latest.logoKey,
            signatureKey: latest.signatureKey,
            footerText: dto.footerText !== undefined ? dto.footerText : latest.footerText,
            dynamicFields: dynamicFields as unknown as Prisma.InputJsonValue,
            isPublished: false,
            createdById: user.id,
          },
        });
      } else {
        await tx.credentialTemplateVersion.update({
          where: { id: latest.id },
          data: {
            layout: dto.layout ?? latest.layout,
            primaryColor: dto.primaryColor ?? latest.primaryColor,
            accentColor: dto.accentColor ?? latest.accentColor,
            footerText: dto.footerText !== undefined ? dto.footerText : latest.footerText,
            dynamicFields: dynamicFields as unknown as Prisma.InputJsonValue,
          },
        });
      }

      return tx.credentialTemplate.update({
        where: { id },
        data: {
          name: dto.name ?? existing.name,
          description: dto.description !== undefined ? dto.description : existing.description,
          schemaId: dto.schemaId !== undefined ? dto.schemaId : existing.schemaId,
          currentVersion: nextVersionNum,
          status: nextStatus,
        },
        include: {
          credentialType: { select: { id: true, code: true, name: true } },
          versions: { orderBy: { version: 'desc' } },
        },
      });
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'TEMPLATE_UPDATED',
      entityType: 'CredentialTemplate',
      entityId: id,
      metadata: { forkedNewVersion: mustForkVersion, currentVersion: updated.currentVersion },
    });

    return updated;
  }

  async publish(id: string, user: AuthUser) {
    const existing = await this.findOne(id, user);
    if (!existing.institutionId && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can publish platform templates');
    }

    const latest = existing.versions[0];
    if (!latest) throw new NotFoundException('Template version missing');

    const updated = await this.prisma.$transaction(async tx => {
      await tx.credentialTemplateVersion.update({
        where: { id: latest.id },
        data: { isPublished: true },
      });

      return tx.credentialTemplate.update({
        where: { id },
        data: {
          status: TemplateStatus.PUBLISHED,
          publishedVersion: latest.version,
        },
        include: {
          credentialType: { select: { id: true, code: true, name: true } },
          versions: { orderBy: { version: 'desc' } },
        },
      });
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'TEMPLATE_PUBLISHED',
      entityType: 'CredentialTemplate',
      entityId: id,
      metadata: { version: latest.version },
    });

    return updated;
  }

  async duplicate(id: string, user: AuthUser) {
    const source = await this.findOne(id, user);
    const latest = source.versions[0];
    if (!latest) throw new NotFoundException('Template version missing');

    const isSuperAdmin = user.role === UserRole.SUPER_ADMIN;
    if (!isSuperAdmin && !user.institutionId) {
      throw new ForbiddenException('Institution association required');
    }

    return this.prisma.$transaction(async tx => {
      const copy = await tx.credentialTemplate.create({
        data: {
          name: `${source.name} (Copy)`,
          description: source.description,
          credentialTypeId: source.credentialTypeId,
          schemaId: source.schemaId,
          institutionId: isSuperAdmin ? null : user.institutionId!,
          status: TemplateStatus.DRAFT,
          currentVersion: 1,
          createdById: user.id,
        },
      });

      await tx.credentialTemplateVersion.create({
        data: {
          templateId: copy.id,
          version: 1,
          layout: latest.layout,
          primaryColor: latest.primaryColor,
          accentColor: latest.accentColor,
          logoKey: latest.logoKey,
          signatureKey: latest.signatureKey,
          footerText: latest.footerText,
          dynamicFields: latest.dynamicFields as Prisma.InputJsonValue,
          isPublished: false,
          createdById: user.id,
        },
      });

      return tx.credentialTemplate.findUnique({
        where: { id: copy.id },
        include: {
          credentialType: { select: { id: true, code: true, name: true } },
          versions: { orderBy: { version: 'desc' } },
        },
      });
    });
  }

  async removeOrArchive(id: string, user: AuthUser) {
    const existing = await this.findOne(id, user);
    if (!existing.institutionId && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can archive platform templates');
    }

    const versionIds = existing.versions.map(v => v.id);
    const usedCount =
      versionIds.length > 0
        ? await this.prisma.certificate.count({
            where: { templateVersionId: { in: versionIds } },
          })
        : 0;

    if (usedCount > 0 || existing.publishedVersion !== null) {
      const archived = await this.prisma.credentialTemplate.update({
        where: { id },
        data: { status: TemplateStatus.ARCHIVED },
      });
      return { action: 'ARCHIVED', template: archived };
    }

    await this.prisma.credentialTemplate.delete({ where: { id } });
    return { action: 'DELETED', id };
  }

  async uploadBrandingAsset(
    id: string,
    kind: 'logo' | 'signature',
    file: Express.Multer.File,
    user: AuthUser,
  ) {
    if (!file) throw new BadRequestException('Image file is required');
    if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype)) {
      throw new BadRequestException('Only PNG or JPEG images are supported for PDFKit branding');
    }
    if (file.size > 2 * 1024 * 1024) {
      throw new BadRequestException('Branding image must be under 2MB');
    }

    const existing = await this.findOne(id, user);
    if (!existing.institutionId && user.role !== UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can update platform template branding');
    }

    const latest = existing.versions[0];
    const ext = file.mimetype === 'image/png' ? 'png' : 'jpg';
    const storageKey = `branding/${id}/${kind}-v${latest.version}.${ext}`;
    await this.storage.saveFile(storageKey, file.buffer, file.mimetype);

    await this.prisma.credentialTemplateVersion.update({
      where: { id: latest.id },
      data: kind === 'logo' ? { logoKey: storageKey } : { signatureKey: storageKey },
    });

    return { storageKey, kind };
  }

  async getVersions(id: string, user: AuthUser) {
    const template = await this.findOne(id, user);
    return template.versions;
  }

  async previewPdf(id: string, user: AuthUser): Promise<Buffer> {
    const template = await this.findOne(id, user);
    const latest = template.versions[0];
    if (!latest) throw new NotFoundException('Template version not found');

    const inst = user.institutionId
      ? await this.prisma.institution.findUnique({ where: { id: user.institutionId } })
      : null;

    const [logoBuffer, signatureBuffer, qrBuffer] = await Promise.all([
      latest.logoKey ? this.storage.getFile(latest.logoKey).catch(() => null) : null,
      latest.signatureKey ? this.storage.getFile(latest.signatureKey).catch(() => null) : null,
      this.qrService.generateQrBuffer('CERT-PREVIEW-SAMPLE'),
    ]);

    const dynamicFields = (latest.dynamicFields as unknown as SchemaFieldDefinition[]).map(f => ({
      label: f.label,
      value: String(f.defaultValue ?? `Sample ${f.label}`),
    }));

    return this.pdfService.generateTemplatedPdf({
      certificateId: 'CERT-PREVIEW-SAMPLE',
      institutionName: inst?.name ?? 'CertiChain Demo University',
      institutionEmail: inst?.officialEmail ?? 'registrar@certichain.dev',
      studentName: 'Jane Sample Student',
      studentNumber: 'SAMPLE-2026-001',
      certificateType: template.credentialType.code,
      courseName: 'Sample Academic Qualification',
      grade: 'First Class with Distinction',
      issueDate: new Date(),
      verificationUrl: this.qrService.getVerificationUrl('CERT-PREVIEW-SAMPLE'),
      qrBuffer,
      layout: latest.layout,
      primaryColor: latest.primaryColor,
      accentColor: latest.accentColor,
      footerText: latest.footerText,
      logoBuffer,
      signatureBuffer,
      dynamicFields,
    });
  }
}

