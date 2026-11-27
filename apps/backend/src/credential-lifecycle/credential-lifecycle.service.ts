import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApprovalStatus,
  BlockchainContractVersion,
  CertificateStatus,
  CertificateType,
  CredentialRelationshipType,
  Prisma,
  StorageProvider,
  TxStatus,
  UserRole,
} from '@prisma/client';
import { AuthUser, SchemaFieldDefinition } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { AuditService } from '../audit/audit.service';
import { CertificateIssuanceJobService } from '../jobs/certificate-issuance.service';
import { PdfService } from '../certificates/pdf/pdf.service';
import { QrService } from '../certificates/qr/qr.service';
import { CredentialSchemasService } from '../credential-schemas/credential-schemas.service';
import { IssuersService } from '../issuers/issuers.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { generateCertificateId } from '../common/utils/idgen.util';
import { IssueV3CredentialDto, SupersedeCredentialDto } from './dto/credential-lifecycle.dto';

const ALLOWED_TRANSITIONS: Record<CertificateStatus, CertificateStatus[]> = {
  PENDING: [CertificateStatus.ACTIVE, CertificateStatus.ISSUED, CertificateStatus.FAILED],
  ISSUED: [
    CertificateStatus.ACTIVE,
    CertificateStatus.SUSPENDED,
    CertificateStatus.REVOKED,
    CertificateStatus.EXPIRED,
    CertificateStatus.SUPERSEDED,
  ],
  ACTIVE: [
    CertificateStatus.SUSPENDED,
    CertificateStatus.REVOKED,
    CertificateStatus.EXPIRED,
    CertificateStatus.SUPERSEDED,
  ],
  REINSTATED: [
    CertificateStatus.SUSPENDED,
    CertificateStatus.REVOKED,
    CertificateStatus.EXPIRED,
    CertificateStatus.SUPERSEDED,
  ],
  SUSPENDED: [CertificateStatus.REINSTATED, CertificateStatus.REVOKED],
  EXPIRED: [CertificateStatus.SUPERSEDED, CertificateStatus.REVOKED],
  REVOKED: [],
  SUPERSEDED: [],
  FAILED: [],
};

@Injectable()
export class CredentialLifecycleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CredentialLifecycleService.name);
  private expiryTimer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly blockchain: BlockchainService,
    private readonly audit: AuditService,
    private readonly issuanceJobs: CertificateIssuanceJobService,
    private readonly pdfService: PdfService,
    private readonly qrService: QrService,
    private readonly schemasService: CredentialSchemasService,
    private readonly config: ConfigService,
    @Optional() private readonly issuersService?: IssuersService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('NODE_ENV') !== 'test') {
      this.expiryTimer = setInterval(() => {
        void this.expireStaleCredentials();
      }, 60 * 60 * 1000);
      this.expiryTimer.unref?.();
    }
  }

  onModuleDestroy(): void {
    if (this.expiryTimer) clearInterval(this.expiryTimer);
  }

  private mapLegacyEnum(code: string): CertificateType {
    if (code === 'DEGREE') return CertificateType.DEGREE;
    if (code === 'DIPLOMA') return CertificateType.DIPLOMA;
    if (code === 'COURSE_COMPLETION') return CertificateType.COURSE_COMPLETION;
    return CertificateType.ACHIEVEMENT;
  }

  async issueV3(dto: IssueV3CredentialDto, admin: AuthUser) {
    if (!admin.institutionId) {
      throw new ForbiddenException('Admin is not associated with an institution');
    }

    const [institution, student, credType] = await Promise.all([
      this.prisma.institution.findUnique({ where: { id: admin.institutionId } }),
      this.prisma.student.findUnique({
        where: { id: dto.studentId },
        include: { user: { select: { name: true, email: true } } },
      }),
      this.prisma.credentialTypeDefinition.findFirst({
        where: {
          OR: [{ id: dto.credentialTypeCode }, { code: dto.credentialTypeCode }],
        },
      }),
    ]);

    if (!institution) throw new NotFoundException('Institution not found');
    if (institution.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new ForbiddenException(`Institution is ${institution.approvalStatus} and cannot issue`);
    }
    if (!student) throw new NotFoundException('Student not found');
    if (student.institutionId !== institution.id) {
      throw new ForbiddenException('Cannot issue credential for another institution student');
    }
    if (!credType) throw new NotFoundException('Credential type not found');
    if (credType.institutionId && credType.institutionId !== institution.id) {
      throw new ForbiddenException('Cannot use another institution custom credential type');
    }

    const issuedByIssuerId =
      admin.role === UserRole.AUTHORIZED_ISSUER && this.issuersService
        ? await this.issuersService.assertCanIssueCredentialType(admin, credType.id)
        : undefined;

    // Resolve template version if provided
    let templateVersion: {
      id: string;
      layout: 'LANDSCAPE' | 'PORTRAIT';
      primaryColor: string;
      accentColor: string;
      logoKey: string | null;
      signatureKey: string | null;
      footerText: string | null;
      dynamicFields: Prisma.JsonValue;
    } | null = null;

    if (dto.templateId) {
      const tpl = await this.prisma.credentialTemplate.findUnique({
        where: { id: dto.templateId },
        include: { versions: { orderBy: { version: 'desc' } } },
      });
      if (!tpl) throw new NotFoundException('Template not found');
      if (tpl.institutionId && tpl.institutionId !== institution.id) {
        throw new ForbiddenException('Cannot use another institution template');
      }
      templateVersion =
        tpl.versions.find(v => v.version === tpl.publishedVersion) ?? tpl.versions[0] ?? null;
    }

    // Validate customFields against schema if provided
    let schemaVersionId: string | null = null;
    let validatedCustomFields = dto.customFields ?? {};
    if (dto.schemaId) {
      const check = await this.schemasService.validateDataForSchema(
        dto.schemaId,
        validatedCustomFields,
        admin,
      );
      schemaVersionId = check.schemaVersionId;
      validatedCustomFields = check.validatedData;
    }

    const certificateId = generateCertificateId(institution.name);
    const verificationUrl = this.qrService.getVerificationUrl(certificateId);
    const qrBuffer = await this.qrService.generateQrBuffer(certificateId);
    const qrStorageKey = `qr/${certificateId}.png`;
    await this.storage.saveFile(qrStorageKey, qrBuffer, 'image/png');

    const [logoBuffer, signatureBuffer] = await Promise.all([
      templateVersion?.logoKey
        ? this.storage.getFile(templateVersion.logoKey).catch(() => null)
        : null,
      templateVersion?.signatureKey
        ? this.storage.getFile(templateVersion.signatureKey).catch(() => null)
        : null,
    ]);

    const templateFields = (templateVersion?.dynamicFields as unknown as SchemaFieldDefinition[]) ?? [];
    const renderedDynamicFields = Object.entries(validatedCustomFields).map(([k, v]) => {
      const match = templateFields.find(f => f.key === k);
      return {
        label: match?.label ?? k,
        value: Array.isArray(v) ? v.join(', ') : String(v),
      };
    });

    const issueDate = new Date(dto.issueDate);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt <= issueDate) {
      throw new BadRequestException('Expiry date must be after issue date');
    }

    const pdfBuffer = await this.pdfService.generateTemplatedPdf({
      certificateId,
      institutionName: institution.name,
      institutionEmail: institution.officialEmail,
      studentName: student.user.name,
      studentNumber: student.studentNumber,
      certificateType: credType.code,
      courseName: dto.courseName,
      grade: dto.grade,
      issueDate,
      expiresAt,
      verificationUrl,
      qrBuffer,
      layout: templateVersion?.layout ?? 'LANDSCAPE',
      primaryColor: templateVersion?.primaryColor ?? '#312e81',
      accentColor: templateVersion?.accentColor ?? '#4f46e5',
      footerText: templateVersion?.footerText,
      logoBuffer,
      signatureBuffer,
      dynamicFields: renderedDynamicFields,
    });

    const certificateHash = computeSha256Hex(pdfBuffer);
    const pdfStorageKey = `pdfs/${certificateId}.pdf`;
    await this.storage.saveFile(pdfStorageKey, pdfBuffer, 'application/pdf');
    const storageProvider =
      this.storage.getActiveProvider() === 's3' ? StorageProvider.S3 : StorageProvider.LOCAL;
    const idempotencyKey = `issue:${certificateId}`;

    const contractVersion = this.blockchainV3?.isV3Configured()
      ? BlockchainContractVersion.V3
      : BlockchainContractVersion.V2;

    const created = await this.prisma.$transaction(async tx => {
      const cert = await tx.certificate.create({
        data: {
          certificateId,
          studentId: student.id,
          institutionId: institution.id,
          certificateType: this.mapLegacyEnum(credType.code),
          courseName: dto.courseName,
          grade: dto.grade,
          issueDate,
          expiresAt,
          certificateHash,
          storageKey: pdfStorageKey,
          storageProvider,
          qrCodeUrl: qrStorageKey,
          status: CertificateStatus.PENDING,
          credentialTypeId: credType.id,
          templateVersionId: templateVersion?.id ?? null,
          schemaVersionId,
          issuedByIssuerId,
          contractVersion,
          customFields: validatedCustomFields as Prisma.InputJsonValue,
        },
      });

      const certTx = await tx.certificateTransaction.create({
        data: {
          certificateId: cert.id,
          txStatus: TxStatus.PENDING,
          idempotencyKey,
          network: this.blockchain.getNetworkName(),
          contractAddress:
            contractVersion === BlockchainContractVersion.V3 && this.blockchainV3
              ? this.blockchainV3.getV3Address()
              : this.blockchain.getContractAddress(),
        },
      });

      await tx.credentialStatusHistory.create({
        data: {
          certificateId: cert.id,
          institutionId: institution.id,
          previousStatus: CertificateStatus.PENDING,
          newStatus: CertificateStatus.PENDING,
          reason: 'Credential created and queued for blockchain anchoring',
          actorUserId: admin.id,
        },
      });

      return { cert, certTx };
    });

    await this.issuanceJobs.enqueue({
      certDbId: created.cert.id,
      txDbId: created.certTx.id,
      certificateId,
      certificateHash,
      institutionId: institution.id,
      institutionName: institution.name,
      walletAddress: institution.walletAddress,
      actorUserId: admin.id,
      studentEmail: student.user.email,
      idempotencyKey,
      contractVersion,
      expiresAtUnix: expiresAt ? Math.floor(expiresAt.getTime() / 1000) : 0,
    });

    return {
      id: created.cert.id,
      certificateId,
      credentialTypeCode: credType.code,
      templateVersionId: templateVersion?.id ?? null,
      schemaVersionId,
      status: CertificateStatus.PENDING,
      expiresAt,
      message: 'V3 Credential PDF generated and queued for blockchain confirmation.',
    };
  }

  async suspend(idOrCertId: string, reason: string, admin: AuthUser) {
    return this.transitionStatus(idOrCertId, CertificateStatus.SUSPENDED, reason, admin);
  }

  async reinstate(idOrCertId: string, reason: string, admin: AuthUser) {
    return this.transitionStatus(idOrCertId, CertificateStatus.REINSTATED, reason, admin);
  }

  async supersede(idOrCertId: string, dto: SupersedeCredentialDto, admin: AuthUser) {
    const oldCert = await this.findAndVerifyOwnership(idOrCertId, admin);
    this.assertTransitionAllowed(oldCert.status, CertificateStatus.SUPERSEDED);

    // Issue replacement first; only mark old SUPERSEDED once replacement is persisted
    const replacement = await this.issueV3(dto, admin);

    await this.prisma.$transaction([
      this.prisma.certificate.update({
        where: { id: oldCert.id },
        data: { status: CertificateStatus.SUPERSEDED },
      }),
      this.prisma.credentialRelationship.create({
        data: {
          sourceCertificateId: oldCert.id,
          targetCertificateId: replacement.id,
          relationshipType: CredentialRelationshipType.SUPERSEDES,
          reason: dto.reason,
          createdById: admin.id,
        },
      }),
      this.prisma.credentialStatusHistory.create({
        data: {
          certificateId: oldCert.id,
          institutionId: oldCert.institutionId,
          previousStatus: oldCert.status,
          newStatus: CertificateStatus.SUPERSEDED,
          reason: dto.reason,
          actorUserId: admin.id,
          metadata: { replacementCertificateId: replacement.certificateId },
        },
      }),
    ]);

    await this.audit.log({
      actorUserId: admin.id,
      action: 'CREDENTIAL_SUPERSEDED',
      entityType: 'Certificate',
      entityId: oldCert.id,
      metadata: {
        oldCertificateId: oldCert.certificateId,
        replacementCertificateId: replacement.certificateId,
        reason: dto.reason,
      },
    });

    return {
      supersededCertificateId: oldCert.certificateId,
      replacement,
    };
  }

  async getLifecycle(idOrCertId: string, requester: AuthUser) {
    const cert = await this.prisma.certificate.findFirst({
      where: { OR: [{ id: idOrCertId }, { certificateId: idOrCertId }] },
      include: {
        credentialType: { select: { id: true, code: true, name: true } },
        templateVersion: { select: { id: true, version: true, layout: true } },
        schemaVersion: { select: { id: true, version: true } },
        supersededByRelations: {
          include: {
            targetCertificate: { select: { id: true, certificateId: true, courseName: true, status: true } },
          },
        },
        supersedesRelations: {
          include: {
            sourceCertificate: { select: { id: true, certificateId: true, courseName: true, status: true } },
          },
        },
      },
    });

    if (!cert) throw new NotFoundException('Credential not found');
    this.assertReadAccess(cert, requester);

    const isExpired = Boolean(cert.expiresAt && cert.expiresAt < new Date());
    return {
      id: cert.id,
      certificateId: cert.certificateId,
      databaseStatus: isExpired && cert.status === CertificateStatus.ACTIVE ? CertificateStatus.EXPIRED : cert.status,
      expiresAt: cert.expiresAt,
      credentialType: cert.credentialType,
      templateVersion: cert.templateVersion,
      schemaVersion: cert.schemaVersion,
      customFields: cert.customFields,
      supersededBy: cert.supersededByRelations.map(r => r.targetCertificate),
      supersedes: cert.supersedesRelations.map(r => r.sourceCertificate),
    };
  }

  async getHistory(idOrCertId: string, requester: AuthUser) {
    const cert = await this.prisma.certificate.findFirst({
      where: { OR: [{ id: idOrCertId }, { certificateId: idOrCertId }] },
    });
    if (!cert) throw new NotFoundException('Credential not found');
    this.assertReadAccess(cert, requester);

    return this.prisma.credentialStatusHistory.findMany({
      where: { certificateId: cert.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async expireStaleCredentials(): Promise<number> {
    const now = new Date();
    const expiredCerts = await this.prisma.certificate.findMany({
      where: {
        status: { in: [CertificateStatus.ACTIVE, CertificateStatus.REINSTATED, CertificateStatus.ISSUED] },
        expiresAt: { lt: now },
      },
      take: 100,
    });

    for (const cert of expiredCerts) {
      await this.prisma.$transaction([
        this.prisma.certificate.update({
          where: { id: cert.id },
          data: { status: CertificateStatus.EXPIRED },
        }),
        this.prisma.credentialStatusHistory.create({
          data: {
            certificateId: cert.id,
            institutionId: cert.institutionId,
            previousStatus: cert.status,
            newStatus: CertificateStatus.EXPIRED,
            reason: 'Credential passed configured expiry date',
          },
        }),
      ]);
    }

    if (expiredCerts.length > 0) {
      this.logger.log(`Marked ${expiredCerts.length} expired credentials`);
    }
    return expiredCerts.length;
  }

  private async transitionStatus(
    idOrCertId: string,
    targetStatus: CertificateStatus,
    reason: string,
    admin: AuthUser,
  ) {
    const cert = await this.findAndVerifyOwnership(idOrCertId, admin);
    this.assertTransitionAllowed(cert.status, targetStatus);

    let onChainTxHash: string | null = null;
    if (cert.contractVersion === BlockchainContractVersion.V3 && this.blockchainV3?.isV3Configured()) {
      if (targetStatus === CertificateStatus.SUSPENDED) {
        const res = await this.blockchainV3.suspendCredential(cert.certificateId, reason);
        onChainTxHash = res.txHash;
      } else if (targetStatus === CertificateStatus.REINSTATED) {
        const res = await this.blockchainV3.reinstateCredential(cert.certificateId);
        onChainTxHash = res.txHash;
      }
    }

    const updated = await this.prisma.$transaction(async tx => {
      const next = await tx.certificate.update({
        where: { id: cert.id },
        data: { status: targetStatus },
      });

      await tx.credentialStatusHistory.create({
        data: {
          certificateId: cert.id,
          institutionId: cert.institutionId,
          previousStatus: cert.status,
          newStatus: targetStatus,
          reason,
          actorUserId: admin.id,
          txHash: onChainTxHash,
        },
      });

      return next;
    });

    await this.audit.log({
      actorUserId: admin.id,
      action: `CREDENTIAL_${targetStatus}`,
      entityType: 'Certificate',
      entityId: cert.id,
      metadata: { certificateId: cert.certificateId, reason },
    });

    return updated;
  }

  private async findAndVerifyOwnership(idOrCertId: string, admin: AuthUser) {
    const cert = await this.prisma.certificate.findFirst({
      where: { OR: [{ id: idOrCertId }, { certificateId: idOrCertId }] },
    });
    if (!cert) throw new NotFoundException('Credential not found');
    if (admin.role !== UserRole.INSTITUTION_ADMIN || cert.institutionId !== admin.institutionId) {
      throw new ForbiddenException('Only the issuing institution admin can manage this credential');
    }
    return cert;
  }

  private assertReadAccess(
    cert: { institutionId: string; studentId: string },
    requester: AuthUser,
  ) {
    if (requester.role === UserRole.SUPER_ADMIN) return;
    if (
      (requester.role === UserRole.INSTITUTION_ADMIN ||
        requester.role === UserRole.AUTHORIZED_ISSUER) &&
      cert.institutionId === requester.institutionId
    ) {
      return;
    }
    if (requester.role === UserRole.STUDENT && cert.studentId === requester.studentId) {
      return;
    }
    throw new ForbiddenException('Access denied to this credential');
  }

  private assertTransitionAllowed(from: CertificateStatus, to: CertificateStatus) {
    const allowed = ALLOWED_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) {
      throw new BadRequestException(`Invalid credential lifecycle transition: ${from} → ${to}`);
    }
  }
}

