import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  CertificateStatus,
  StorageProvider,
  TxStatus,
  UserRole,
} from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { generateCertificateId } from '../common/utils/idgen.util';
import { PdfService } from './pdf/pdf.service';
import { QrService } from './qr/qr.service';
import { IssueCertificateDto } from './dto/issue-certificate.dto';

@Injectable()
export class CertificatesService {
  private readonly logger = new Logger(CertificatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly blockchain: BlockchainService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly pdfService: PdfService,
    private readonly qrService: QrService,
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
    await this.storage.saveFile(qrStorageKey, qrBuffer);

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
    await this.storage.saveFile(pdfStorageKey, pdfBuffer);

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
          storageProvider: StorageProvider.LOCAL,
          qrCodeUrl: qrStorageKey,
          status: CertificateStatus.PENDING,
        },
      });

      const certTx = await tx.certificateTransaction.create({
        data: {
          certificateId: cert.id,
          txStatus: TxStatus.PENDING,
          network: this.blockchain.getNetworkName(),
          contractAddress: this.blockchain.getContractAddress(),
        },
      });

      return { cert, certTx };
    });

    // Dispatch async blockchain registration without blocking HTTP response
    setImmediate(() => {
      void this.processBlockchainIssuance(
        created.cert.id,
        created.certTx.id,
        certificateId,
        certificateHash,
        institution.id,
        institution.name,
        institution.walletAddress,
        admin.id,
        student.user.email,
      );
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

  private async processBlockchainIssuance(
    certDbId: string,
    txDbId: string,
    certificateId: string,
    certificateHash: string,
    institutionId: string,
    institutionName: string,
    walletAddress: string | null,
    actorUserId: string,
    studentEmail: string,
  ): Promise<void> {
    try {
      if (!this.blockchain.isConfigured()) {
        throw new Error('Smart contract address is not configured in CONTRACT_ADDRESS');
      }

      // Ensure institution is authorized on-chain (idempotent)
      await this.blockchain.ensureInstitutionAuthorized(
        institutionId,
        institutionName,
        walletAddress,
      );

      const receipt = await this.blockchain.issueCertificate(
        certificateId,
        certificateHash,
        institutionId,
        async txHash => {
          await this.prisma.certificateTransaction.update({
            where: { id: txDbId },
            data: {
              txHash,
              txStatus: TxStatus.SUBMITTED,
              submittedAt: new Date(),
            },
          });
        },
      );

      await this.prisma.$transaction([
        this.prisma.certificateTransaction.update({
          where: { id: txDbId },
          data: {
            txHash: receipt.txHash,
            txStatus: TxStatus.CONFIRMED,
            blockNumber: BigInt(receipt.blockNumber),
            gasUsed: BigInt(receipt.gasUsed),
            contractAddress: receipt.contractAddress,
            network: receipt.network,
            confirmedAt: new Date(),
          },
        }),
        this.prisma.certificate.update({
          where: { id: certDbId },
          data: { status: CertificateStatus.ACTIVE },
        }),
      ]);

      await this.audit.log({
        actorUserId,
        action: 'CERTIFICATE_ISSUED',
        entityType: 'Certificate',
        entityId: certDbId,
        metadata: { certificateId, txHash: receipt.txHash, blockNumber: receipt.blockNumber },
      });

      await this.notifications.send({
        recipientEmail: studentEmail,
        subject: `New Academic Certificate Issued (${certificateId})`,
        message: `Your certificate for ${institutionName} has been confirmed on the blockchain.`,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Blockchain issuance failed for ${certificateId}: ${errorMessage}`);

      await this.prisma.$transaction([
        this.prisma.certificateTransaction.update({
          where: { id: txDbId },
          data: {
            txStatus: TxStatus.FAILED,
            errorMessage,
          },
        }),
        this.prisma.certificate.update({
          where: { id: certDbId },
          data: { status: CertificateStatus.FAILED },
        }),
      ]);
    }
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
    const buffer = await this.storage.getFile(cert.storageKey);
    return { buffer, certificateId: cert.certificateId };
  }

  async getQrFile(idOrCertId: string, requester: AuthUser) {
    const cert = await this.findOne(idOrCertId, requester);
    if (!cert.qrCodeUrl) {
      return this.qrService.generateQrBuffer(cert.certificateId);
    }
    return this.storage.getFile(cert.qrCodeUrl);
  }

  async revoke(idOrCertId: string, reason: string, admin: AuthUser) {
    const cert = await this.findOne(idOrCertId, admin);

    if (admin.role !== UserRole.INSTITUTION_ADMIN || cert.institutionId !== admin.institutionId) {
      throw new ForbiddenException('Only the issuing institution admin can revoke this certificate');
    }

    if (cert.status === CertificateStatus.REVOKED) {
      throw new BadRequestException('Certificate is already revoked');
    }

    if (cert.status !== CertificateStatus.ACTIVE) {
      throw new BadRequestException('Only ACTIVE certificates can be revoked');
    }

    const receipt = await this.blockchain.revokeCertificate(cert.certificateId, reason);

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
    if (requester.role === UserRole.INSTITUTION_ADMIN) {
      if (cert.institutionId !== requester.institutionId) {
        throw new ForbiddenException('Access denied to another institution certificate');
      }
      return;
    }
    if (requester.role === UserRole.STUDENT) {
      if (cert.studentId !== requester.studentId) {
        throw new ForbiddenException('You can only access your own certificates');
      }
    }
  }
}

