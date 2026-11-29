import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ApprovalStatus,
  BlockchainContractVersion,
  CertificateStatus,
  StorageProvider,
  TxStatus,
  UserRole,
} from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { AuditService } from '../audit/audit.service';
import { CertificateIssuanceJobService } from '../jobs/certificate-issuance.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { generateCertificateId } from '../common/utils/idgen.util';
import { PdfService } from './pdf/pdf.service';
import { QrService } from './qr/qr.service';
import { IssueCertificateDto } from './dto/issue-certificate.dto';

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly blockchain: BlockchainService,
    private readonly audit: AuditService,
    private readonly issuanceJobs: CertificateIssuanceJobService,
    private readonly pdfService: PdfService,
    private readonly qrService: QrService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  async issue(dto: IssueCertificateDto, admin: AuthUser) {
    if (!admin.institutionId) {
      throw new ForbiddenException('Admin is not associated with an institution');
    }

    const [institution, student] = await Promise.all([
      this.prisma.institution.findUnique({ where: { id: admin.institutionId } }),
      this.prisma.student.findUnique({
        where: { id: dto.studentId },
        include: { user: { select: { name: true, email: true } } },
      }),
    ]);

    if (!institution) throw new NotFoundException('Institution not found');
    if (institution.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new ForbiddenException(
        `Institution is currently ${institution.approvalStatus} and cannot issue certificates`,
      );
    }

    if (!student) throw new NotFoundException('Student not found');
    if (student.institutionId !== institution.id) {
      throw new ForbiddenException('Cannot issue certificate for a student from another institution');
    }

    const certificateId = generateCertificateId(institution.name);
    const verificationUrl = this.qrService.getVerificationUrl(certificateId);
    const qrBuffer = await this.qrService.generateQrBuffer(certificateId);
    const qrStorageKey = `qr/${certificateId}.png`;
    await this.storage.saveFile(qrStorageKey, qrBuffer, 'image/png');

    const issueDate = new Date(dto.issueDate);
    const pdfBuffer = await this.pdfService.generateCertificatePdf({
      certificateId,
      institutionName: institution.name,
      institutionEmail: institution.officialEmail,
      studentName: student.user.name,
      studentNumber: student.studentNumber,
      certificateType: dto.certificateType,
      courseName: dto.courseName,
      grade: dto.grade,
      issueDate,
      verificationUrl,
      qrBuffer,
    });

    const certificateHash = computeSha256Hex(pdfBuffer);
    const pdfStorageKey = `pdfs/${certificateId}.pdf`;
    await this.storage.saveFile(pdfStorageKey, pdfBuffer, 'application/pdf');
    const storageProvider =
      this.storage.getActiveProvider() === 's3' ? StorageProvider.S3 : StorageProvider.LOCAL;
    const idempotencyKey = `issue:${certificateId}`;

    const created = await this.prisma.$transaction(async tx => {
      const cert = await tx.certificate.create({
        data: {
          certificateId,
          studentId: student.id,
          institutionId: institution.id,
          certificateType: dto.certificateType,
          courseName: dto.courseName,
          grade: dto.grade,
          issueDate,
          certificateHash,
          storageKey: pdfStorageKey,
          storageProvider,
          qrCodeUrl: qrStorageKey,
          status: CertificateStatus.PENDING,
        },
      });

      const certTx = await tx.certificateTransaction.create({
        data: {
          certificateId: cert.id,
          txStatus: TxStatus.PENDING,
          idempotencyKey,
          network: this.blockchain.getNetworkName(),
          contractAddress: this.blockchain.getContractAddress(),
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
    });

    return {
      id: created.cert.id,
      certificateId,
      certificateHash,
      status: CertificateStatus.PENDING,
      txStatus: TxStatus.PENDING,
      message: 'Certificate PDF generated and queued for blockchain registration.',
    };
  }

  async findAll(requester: AuthUser, status?: CertificateStatus) {
    const where: Record<string, unknown> = status ? { status } : {};

    if (requester.role === UserRole.INSTITUTION_ADMIN) {
      if (!requester.institutionId) {
        throw new ForbiddenException('Admin is not linked to an institution');
      }
      where.institutionId = requester.institutionId;
    } else if (requester.role === UserRole.STUDENT) {
      if (!requester.studentId) {
        throw new ForbiddenException('Student profile not found');
      }
      where.studentId = requester.studentId;
    }

    const certs = await this.prisma.certificate.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        institution: { select: { id: true, name: true, officialEmail: true } },
        student: {
          select: {
            id: true,
            studentNumber: true,
            user: { select: { name: true, email: true } },
          },
        },
        transactions: { orderBy: { createdAt: 'desc' }, take: 1 },
        revocation: true,
      },
    });

    return certs.map(({ transactions, ...c }) => ({
      ...c,
      blockchainTransaction: transactions[0]
        ? {
            ...transactions[0],
            blockNumber: transactions[0].blockNumber ? Number(transactions[0].blockNumber) : undefined,
            gasUsed: transactions[0].gasUsed ? Number(transactions[0].gasUsed) : undefined,
          }
        : undefined,
    }));
  }

  async findOne(idOrCertId: string, requester: AuthUser) {
    const cert = await this.prisma.certificate.findFirst({
      where: {
        OR: [{ id: idOrCertId }, { certificateId: idOrCertId }],
      },
      include: {
        institution: { select: { id: true, name: true, officialEmail: true } },
        student: {
          select: {
            id: true,
            studentNumber: true,
            department: true,
            course: true,
            user: { select: { name: true, email: true } },
          },
        },
        transactions: { orderBy: { createdAt: 'desc' }, take: 1 },
        revocation: true,
      },
    });

    if (!cert) throw new NotFoundException('Certificate not found');
    this.assertOwnership(cert, requester);

    const { transactions, ...rest } = cert;
    return {
      ...rest,
      blockchainTransaction: transactions[0]
        ? {
            ...transactions[0],
            blockNumber: transactions[0].blockNumber ? Number(transactions[0].blockNumber) : undefined,
            gasUsed: transactions[0].gasUsed ? Number(transactions[0].gasUsed) : undefined,
          }
        : undefined,
    };
  }

  async getPdfFile(idOrCertId: string, requester: AuthUser) {
    const cert = await this.findOne(idOrCertId, requester);
    try {
      const buffer = await this.storage.getFile(cert.storageKey);
      return { buffer, certificateId: cert.certificateId };
    } catch {
      const verificationUrl = this.qrService.getVerificationUrl(cert.certificateId);
      const qrBuffer = await this.qrService.generateQrBuffer(cert.certificateId);

      let buffer: Buffer;
      const tpl = cert.templateVersionId
        ? await this.prisma.credentialTemplateVersion.findUnique({
            where: { id: cert.templateVersionId },
          })
        : null;

      if (tpl) {
        buffer = await this.pdfService.generateTemplatedPdf({
          certificateId: cert.certificateId,
          institutionName: cert.institution.name,
          institutionEmail: cert.institution.officialEmail,
          studentName: cert.student.user.name,
          studentNumber: cert.student.studentNumber,
          certificateType: cert.certificateType,
          courseName: cert.courseName,
          grade: cert.grade,
          issueDate: new Date(cert.issueDate),
          expiresAt: cert.expiresAt ? new Date(cert.expiresAt) : null,
          verificationUrl,
          qrBuffer,
          layout: tpl.layout,
          primaryColor: tpl.primaryColor,
          accentColor: tpl.accentColor,
          footerText: tpl.footerText,
        });
      } else {
        buffer = await this.pdfService.generateCertificatePdf({
          certificateId: cert.certificateId,
          institutionName: cert.institution.name,
          institutionEmail: cert.institution.officialEmail,
          studentName: cert.student.user.name,
          studentNumber: cert.student.studentNumber,
          certificateType: cert.certificateType,
          courseName: cert.courseName,
          grade: cert.grade,
          issueDate: new Date(cert.issueDate),
          verificationUrl,
          qrBuffer,
        });
      }

      await this.storage.saveFile(cert.storageKey, buffer, 'application/pdf').catch(() => undefined);
      return { buffer, certificateId: cert.certificateId };
    }
  }

  async getQrFile(idOrCertId: string, requester: AuthUser) {
    const cert = await this.findOne(idOrCertId, requester);
    if (!cert.qrCodeUrl) {
      return this.qrService.generateQrBuffer(cert.certificateId);
    }
    try {
      return await this.storage.getFile(cert.qrCodeUrl);
    } catch {
      const qrBuffer = await this.qrService.generateQrBuffer(cert.certificateId);
      await this.storage.saveFile(cert.qrCodeUrl, qrBuffer, 'image/png').catch(() => undefined);
      return qrBuffer;
    }
  }

  async revoke(idOrCertId: string, reason: string, admin: AuthUser) {
    const cert = await this.findOne(idOrCertId, admin);

    if (admin.role !== UserRole.INSTITUTION_ADMIN || cert.institutionId !== admin.institutionId) {
      throw new ForbiddenException('Only the issuing institution admin can revoke this certificate');
    }

    if (cert.status === CertificateStatus.REVOKED) {
      throw new BadRequestException('Certificate is already revoked');
    }

    if (
      cert.status !== CertificateStatus.ACTIVE &&
      cert.status !== CertificateStatus.REINSTATED
    ) {
      throw new BadRequestException('Only ACTIVE or REINSTATED certificates can be revoked');
    }

    const receipt =
      cert.contractVersion === BlockchainContractVersion.V3 && this.blockchainV3?.isV3Configured()
        ? await this.blockchainV3.revokeCredential(cert.certificateId, reason)
        : await this.blockchain.revokeCertificate(cert.certificateId, reason);

    await this.prisma.$transaction([
      this.prisma.revocationLog.create({
        data: {
          certificateId: cert.id,
          reason,
          revokedById: admin.id,
          txHash: receipt.txHash,
          txStatus: TxStatus.CONFIRMED,
        },
      }),
      this.prisma.certificate.update({
        where: { id: cert.id },
        data: { status: CertificateStatus.REVOKED },
      }),
    ]);

    await this.audit.log({
      actorUserId: admin.id,
      action: 'CERTIFICATE_REVOKED',
      entityType: 'Certificate',
      entityId: cert.id,
      metadata: { certificateId: cert.certificateId, reason, txHash: receipt.txHash },
    });

    return {
      certificateId: cert.certificateId,
      status: CertificateStatus.REVOKED,
      txHash: receipt.txHash,
      reason,
    };
  }

  private assertOwnership(
    cert: { institutionId: string; studentId: string },
    requester: AuthUser,
  ) {
    if (requester.role === UserRole.SUPER_ADMIN) return;
    if (
      requester.role === UserRole.INSTITUTION_ADMIN ||
      requester.role === UserRole.AUTHORIZED_ISSUER
    ) {
      if (cert.institutionId !== requester.institutionId) {
        throw new ForbiddenException('Access denied to another institution certificate');
      }
      return;
    }
    if (requester.role === UserRole.STUDENT) {
      if (cert.studentId !== requester.studentId) {
        throw new ForbiddenException('You can only access your own certificates');
      }
      return;
    }
    throw new ForbiddenException('Access denied to certificate');
  }
}

