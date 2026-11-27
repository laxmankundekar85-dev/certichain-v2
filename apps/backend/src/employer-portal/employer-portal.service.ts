import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConsentStatus, UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { VerifiableCredentialsService } from '../verifiable-credentials/verifiable-credentials.service';
import { LogEmployerVerifyDto, RequestConsentDto, RespondConsentDto } from './dto/employer-portal.dto';

@Injectable()
export class EmployerPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly vcService: VerifiableCredentialsService,
  ) {}

  async requestConsent(dto: RequestConsentDto, employer: AuthUser) {
    const cert = await this.prisma.certificate.findUnique({
      where: { certificateId: dto.certificateId },
      include: { student: { include: { user: { select: { email: true, name: true } } } } },
    });
    if (!cert) throw new NotFoundException('Certificate not found');

    const existingPending = await this.prisma.employerVerificationRequest.findFirst({
      where: {
        employerUserId: employer.id,
        certificateId: cert.certificateId,
        status: ConsentStatus.PENDING,
      },
    });
    if (existingPending) {
      throw new BadRequestException('A pending consent request already exists for this credential');
    }

    const req = await this.prisma.employerVerificationRequest.create({
      data: {
        employerUserId: employer.id,
        employerEmail: employer.email,
        employerOrg: dto.employerOrg ?? employer.name,
        certificateId: cert.certificateId,
        studentId: cert.studentId,
        requestedFields: dto.requestedFields,
        reason: dto.reason ?? 'Pre-employment credential verification',
        status: ConsentStatus.PENDING,
      },
    });

    await this.notifications.send({
      recipientEmail: cert.student.user.email,
      subject: `Verification Consent Request from ${req.employerOrg}`,
      message: `${req.employerOrg} (${employer.email}) requested access to verify credential ${cert.certificateId}. Review in your Student Wallet.`,
    });

    await this.audit.log({
      actorUserId: employer.id,
      action: 'EMPLOYER_CONSENT_REQUESTED',
      entityType: 'EmployerVerificationRequest',
      entityId: req.id,
      metadata: { certificateId: cert.certificateId },
    });

    return req;
  }

  async listStudentConsentRequests(student: AuthUser) {
    if (!student.studentId) return [];
    return this.prisma.employerVerificationRequest.findMany({
      where: { studentId: student.studentId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async respondToConsent(requestId: string, dto: RespondConsentDto, student: AuthUser) {
    const req = await this.prisma.employerVerificationRequest.findUnique({
      where: { id: requestId },
    });
    if (!req) throw new NotFoundException('Consent request not found');
    if (student.role === UserRole.STUDENT && req.studentId !== student.studentId) {
      throw new ForbiddenException('Cannot respond to another student consent request');
    }
    if (req.status !== ConsentStatus.PENDING) {
      throw new BadRequestException(`Consent request is already ${req.status}`);
    }

    let shareResult: Awaited<ReturnType<VerifiableCredentialsService['createSelectiveDisclosureShare']>> | null = null;
    if (dto.decision === 'APPROVED') {
      const fields = dto.disclosedFields?.length
        ? dto.disclosedFields
        : (req.requestedFields as string[]);
      shareResult = await this.vcService.createSelectiveDisclosureShare(
        {
          certificateId: req.certificateId,
          disclosedFields: fields,
          recipientEmail: req.employerEmail,
          expiresInHours: 168,
        },
        student,
      );
    }

    const updated = await this.prisma.employerVerificationRequest.update({
      where: { id: req.id },
      data: {
        status: dto.decision === 'APPROVED' ? ConsentStatus.APPROVED : ConsentStatus.DENIED,
        shareTokenId: shareResult?.shareId ?? null,
        respondedAt: new Date(),
      },
    });

    await this.notifications.send({
      recipientEmail: req.employerEmail,
      subject: `Verification Consent ${dto.decision} for ${req.certificateId}`,
      message:
        dto.decision === 'APPROVED' && shareResult
          ? `Candidate approved your request. Verify using link: ${shareResult.shareUrl}`
          : `Candidate declined your verification consent request for ${req.certificateId}.`,
    });

    return {
      request: updated,
      shareUrl: shareResult?.shareUrl ?? null,
      sdJwtPresentation: shareResult?.sdJwtPresentation ?? null,
    };
  }

  async listEmployerRequests(employer: AuthUser) {
    return this.prisma.employerVerificationRequest.findMany({
      where: { employerUserId: employer.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async logVerification(dto: LogEmployerVerifyDto, employer: AuthUser) {
    return this.prisma.employerVerificationHistory.create({
      data: {
        employerUserId: employer.id,
        certificateId: dto.certificateId,
        verificationMode: dto.verificationMode,
        result: dto.result,
      },
    });
  }

  async getVerificationHistory(employer: AuthUser) {
    return this.prisma.employerVerificationHistory.findMany({
      where: { employerUserId: employer.id },
      orderBy: { verifiedAt: 'desc' },
      take: 50,
    });
  }
}

