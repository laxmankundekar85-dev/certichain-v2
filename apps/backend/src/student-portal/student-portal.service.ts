import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CertificateStatus, CorrectionStatus, UserRole } from '@prisma/client';
import { randomBytes } from 'crypto';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import {
  CorrectionDecision,
  CreateCorrectionRequestDto,
  CreatePortfolioShareDto,
  ReviewCorrectionRequestDto,
} from './dto/student-portal.dto';

@Injectable()
export class StudentPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private async resolveStudent(user: AuthUser) {
    const student = await this.prisma.student.findUnique({
      where: { userId: user.id },
      include: {
        user: { select: { id: true, name: true, email: true } },
        institution: { select: { id: true, name: true, officialEmail: true, country: true, city: true } },
      },
    });
    if (!student) {
      throw new ForbiddenException('Student profile not found for this account');
    }
    return student;
  }

  async getPortfolio(user: AuthUser) {
    const student = await this.resolveStudent(user);
    const certificates = await this.prisma.certificate.findMany({
      where: { studentId: student.id },
      orderBy: { issueDate: 'desc' },
      include: {
        institution: { select: { id: true, name: true } },
        credentialType: { select: { code: true, name: true } },
        transactions: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    const verifiedCertificates = certificates.filter(
      c => c.status === CertificateStatus.ACTIVE || c.status === CertificateStatus.REINSTATED,
    );

    const skills = Array.from(
      new Set(
        verifiedCertificates
          .flatMap(c => [c.courseName, c.credentialType?.name])
          .filter((v): v is string => Boolean(v && v.trim())),
      ),
    );

    return {
      student: {
        id: student.id,
        name: student.user.name,
        studentNumber: student.studentNumber,
        department: student.department,
        course: student.course,
        yearOfPassing: student.yearOfPassing,
        institution: student.institution,
      },
      summary: {
        totalCredentials: certificates.length,
        verifiedCredentials: verifiedCertificates.length,
        achievementsCount: verifiedCertificates.filter(c => c.certificateType === 'ACHIEVEMENT').length,
      },
      skills,
      certificates: certificates.map(({ transactions, ...c }) => ({
        ...c,
        txHash: transactions[0]?.txHash ?? null,
        txStatus: transactions[0]?.txStatus ?? null,
      })),
    };
  }

  async createPortfolioShare(user: AuthUser, dto: CreatePortfolioShareDto) {
    const student = await this.resolveStudent(user);
    const ownedCerts = await this.prisma.certificate.findMany({
      where: {
        studentId: student.id,
        certificateId: { in: dto.certificateIds },
        status: { in: [CertificateStatus.ACTIVE, CertificateStatus.REINSTATED] },
      },
      select: { certificateId: true },
    });

    if (ownedCerts.length === 0) {
      throw new BadRequestException('Select at least one active verified credential to share');
    }

    const rawToken = randomBytes(24).toString('base64url');
    const tokenHash = computeSha256Hex(Buffer.from(rawToken, 'utf-8'));
    const expiresAt = new Date(Date.now() + (dto.expiresInHours ?? 168) * 3600 * 1000);

    const share = await this.prisma.studentPortfolioShare.create({
      data: {
        studentId: student.id,
        tokenHash,
        title: dto.title?.trim() || 'Verified Academic Portfolio',
        includeProfile: dto.includeProfile ?? true,
        includeSkills: dto.includeSkills ?? true,
        certificateIds: ownedCerts.map(c => c.certificateId),
        expiresAt,
      },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'PORTFOLIO_SHARE_CREATED',
      entityType: 'StudentPortfolioShare',
      entityId: share.id,
      metadata: { certificateCount: ownedCerts.length, expiresAt },
    });

    return {
      shareId: share.id,
      token: rawToken,
      expiresAt: share.expiresAt,
      certificateIds: ownedCerts.map(c => c.certificateId),
    };
  }

  async listPortfolioShares(user: AuthUser) {
    const student = await this.resolveStudent(user);
    return this.prisma.studentPortfolioShare.findMany({
      where: { studentId: student.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokePortfolioShare(user: AuthUser, id: string) {
    const student = await this.resolveStudent(user);
    const share = await this.prisma.studentPortfolioShare.findUnique({ where: { id } });
    if (!share || share.studentId !== student.id) {
      throw new NotFoundException('Portfolio share link not found');
    }
    return this.prisma.studentPortfolioShare.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  async viewPublicPortfolio(rawToken: string) {
    const tokenHash = computeSha256Hex(Buffer.from(rawToken, 'utf-8'));
    const share = await this.prisma.studentPortfolioShare.findUnique({ where: { tokenHash } });
    if (!share || share.revokedAt || share.expiresAt < new Date()) {
      throw new NotFoundException('Portfolio share link is invalid, expired, or revoked');
    }

    const student = await this.prisma.student.findUnique({
      where: { id: share.studentId },
      include: {
        user: { select: { name: true } },
        institution: { select: { name: true, country: true, city: true } },
      },
    });
    if (!student) throw new NotFoundException('Portfolio owner not found');

    const certIds = Array.isArray(share.certificateIds) ? (share.certificateIds as string[]) : [];
    const certs = await this.prisma.certificate.findMany({
      where: {
        studentId: student.id,
        certificateId: { in: certIds },
        status: { in: [CertificateStatus.ACTIVE, CertificateStatus.REINSTATED] },
      },
      select: {
        certificateId: true,
        certificateType: true,
        courseName: true,
        grade: true,
        issueDate: true,
        status: true,
        contractVersion: true,
        institution: { select: { name: true } },
        credentialType: { select: { name: true } },
      },
    });

    await this.prisma.studentPortfolioShare.update({
      where: { id: share.id },
      data: { viewCount: { increment: 1 } },
    });

    const skills = share.includeSkills
      ? Array.from(
          new Set(
            certs
              .flatMap(c => [c.courseName, c.credentialType?.name])
              .filter((v): v is string => Boolean(v)),
          ),
        )
      : [];

    return {
      title: share.title,
      expiresAt: share.expiresAt,
      profile: share.includeProfile
        ? {
            name: student.user.name,
            department: student.department,
            course: student.course,
            yearOfPassing: student.yearOfPassing,
            institutionName: student.institution.name,
          }
        : null,
      skills,
      certificates: certs,
    };
  }

  async createCorrectionRequest(user: AuthUser, dto: CreateCorrectionRequestDto) {
    const student = await this.resolveStudent(user);
    const cert = await this.prisma.certificate.findFirst({
      where: {
        OR: [{ id: dto.certificateId }, { certificateId: dto.certificateId }],
      },
    });
    if (!cert) throw new NotFoundException('Certificate not found');
    if (cert.studentId !== student.id) {
      throw new ForbiddenException('You can only request corrections for your own certificates');
    }

    const req = await this.prisma.credentialCorrectionRequest.create({
      data: {
        certificateId: cert.certificateId,
        studentId: student.id,
        institutionId: cert.institutionId,
        fieldName: dto.fieldName.trim(),
        currentValue: dto.currentValue.trim(),
        requestedValue: dto.requestedValue.trim(),
        reason: dto.reason.trim(),
        status: CorrectionStatus.PENDING,
      },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: 'CORRECTION_REQUEST_SUBMITTED',
      entityType: 'CredentialCorrectionRequest',
      entityId: req.id,
      metadata: {
        certificateId: cert.certificateId,
        fieldName: req.fieldName,
      },
    });

    await this.notifications.notifyRole(
      'INSTITUTION_ADMIN',
      {
        title: 'New Credential Correction Request',
        message: `${student.user.name} requested a correction on ${cert.certificateId} (${req.fieldName}).`,
        category: 'WARNING',
        link: '/institution/approvals',
        dedupeKey: `corr-req:${req.id}`,
      },
      cert.institutionId,
    );

    return req;
  }

  async listStudentCorrectionRequests(user: AuthUser) {
    const student = await this.resolveStudent(user);
    return this.prisma.credentialCorrectionRequest.findMany({
      where: { studentId: student.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listInstitutionCorrectionRequests(user: AuthUser) {
    if (!user.institutionId) {
      throw new ForbiddenException('User is not associated with an institution');
    }
    return this.prisma.credentialCorrectionRequest.findMany({
      where: { institutionId: user.institutionId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async reviewCorrectionRequest(
    user: AuthUser,
    id: string,
    dto: ReviewCorrectionRequestDto,
  ) {
    if (
      user.role !== UserRole.INSTITUTION_ADMIN &&
      user.role !== UserRole.AUTHORIZED_ISSUER
    ) {
      throw new ForbiddenException('Only authorized institution staff can review correction requests');
    }

    const req = await this.prisma.credentialCorrectionRequest.findUnique({ where: { id } });
    if (!req) throw new NotFoundException('Correction request not found');
    if (req.institutionId !== user.institutionId) {
      throw new ForbiddenException('Cannot review correction requests for another institution');
    }
    if (req.status !== CorrectionStatus.PENDING) {
      throw new BadRequestException('Correction request has already been reviewed');
    }

    const nextStatus =
      dto.decision === CorrectionDecision.APPROVED
        ? CorrectionStatus.APPROVED
        : CorrectionStatus.REJECTED;

    // Never silently overwrite the issued certificate; record approval & guide lifecycle supersede/reissue.
    const updated = await this.prisma.credentialCorrectionRequest.update({
      where: { id },
      data: {
        status: nextStatus,
        reviewedByUserId: user.id,
        reviewerNotes: dto.reviewerNotes?.trim() || null,
        reviewedAt: new Date(),
      },
    });

    const student = await this.prisma.student.findUnique({
      where: { id: req.studentId },
      include: { user: { select: { id: true, email: true } } },
    });

    await this.audit.log({
      actorUserId: user.id,
      action: `CORRECTION_REQUEST_${nextStatus}`,
      entityType: 'CredentialCorrectionRequest',
      entityId: id,
      metadata: {
        certificateId: req.certificateId,
        fieldName: req.fieldName,
        reviewerNotes: dto.reviewerNotes,
      },
    });

    if (student?.user) {
      await this.notifications.notifyUser({
        userId: student.user.id,
        email: student.user.email,
        title: `Correction Request ${nextStatus}`,
        message: `Your correction request for ${req.certificateId} (${req.fieldName}) was ${nextStatus.toLowerCase()}.`,
        category: nextStatus === CorrectionStatus.APPROVED ? 'SUCCESS' : 'WARNING',
        link: '/student/corrections',
        dedupeKey: `corr-decision:${id}:${nextStatus}`,
      });
    }

    return updated;
  }

  async getStudentActivity(user: AuthUser) {
    const student = await this.resolveStudent(user);
    const certs = await this.prisma.certificate.findMany({
      where: { studentId: student.id },
      select: { id: true, certificateId: true, courseName: true, issueDate: true, status: true, createdAt: true },
    });

    const certIds = certs.map(c => c.certificateId);
    const certDbIds = certs.map(c => c.id);

    const [verifications, shares, statusHistory, corrections] = await Promise.all([
      certIds.length
        ? this.prisma.verificationLog.findMany({
            where: { certificateId: { in: certIds } },
            orderBy: { verifiedAt: 'desc' },
            take: 30,
          })
        : [],
      this.prisma.credentialShareToken.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      certDbIds.length
        ? this.prisma.credentialStatusHistory.findMany({
            where: { certificateId: { in: certDbIds } },
            orderBy: { createdAt: 'desc' },
            take: 30,
          })
        : [],
      this.prisma.credentialCorrectionRequest.findMany({
        where: { studentId: student.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const events = [
      ...certs.map(c => ({
        id: `issued-${c.id}`,
        type: 'CREDENTIAL_ISSUED',
        title: `Credential ${c.certificateId} (${c.courseName})`,
        detail: `Status: ${c.status}`,
        timestamp: c.createdAt,
      })),
      ...verifications.map(v => ({
        id: `verify-${v.id}`,
        type: 'CREDENTIAL_VERIFIED',
        title: `Verified ${v.certificateId} via ${v.verificationMethod}`,
        detail: `Result: ${v.verificationResult}`,
        timestamp: v.verifiedAt,
      })),
      ...shares.map(s => ({
        id: `share-${s.id}`,
        type: 'CREDENTIAL_SHARED',
        title: `Shared ${s.certificateId}`,
        detail: `Views: ${s.accessCount}${s.revokedAt ? ' (Revoked)' : ''}`,
        timestamp: s.createdAt,
      })),
      ...statusHistory.map(h => ({
        id: `status-${h.id}`,
        type: 'STATUS_CHANGED',
        title: `Status changed ${h.previousStatus} → ${h.newStatus}`,
        detail: h.reason ?? 'Institution lifecycle update',
        timestamp: h.createdAt,
      })),
      ...corrections.map(r => ({
        id: `corr-${r.id}`,
        type: 'CORRECTION_REQUEST',
        title: `Correction request on ${r.certificateId} (${r.fieldName})`,
        detail: `Status: ${r.status}`,
        timestamp: r.updatedAt,
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return events.slice(0, 60);
  }
}
