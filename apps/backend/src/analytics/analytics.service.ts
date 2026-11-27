import { ForbiddenException, Injectable } from '@nestjs/common';
import { ApprovalStatus, CertificateStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSuperAdminAnalytics() {
    const [
      totalInstitutions,
      approvedInstitutions,
      pendingInstitutions,
      suspendedInstitutions,
      totalStudents,
      totalCertificates,
      activeCertificates,
      revokedCertificates,
      totalVerifications,
      recentActivity,
      recentCerts,
    ] = await Promise.all([
      this.prisma.institution.count(),
      this.prisma.institution.count({ where: { approvalStatus: ApprovalStatus.APPROVED } }),
      this.prisma.institution.count({ where: { approvalStatus: ApprovalStatus.PENDING } }),
      this.prisma.institution.count({ where: { approvalStatus: ApprovalStatus.SUSPENDED } }),
      this.prisma.student.count(),
      this.prisma.certificate.count(),
      this.prisma.certificate.count({ where: { status: CertificateStatus.ACTIVE } }),
      this.prisma.certificate.count({ where: { status: CertificateStatus.REVOKED } }),
      this.prisma.verificationLog.count(),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { actor: { select: { name: true, email: true, role: true } } },
      }),
      this.prisma.certificate.findMany({
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
        take: 200,
      }),
    ]);

    return {
      totalInstitutions,
      approvedInstitutions,
      pendingInstitutions,
      suspendedInstitutions,
      totalStudents,
      totalCertificates,
      activeCertificates,
      revokedCertificates,
      totalVerifications,
      recentActivity,
      issuanceTrend: this.buildTrend(recentCerts.map(c => c.createdAt)),
    };
  }

  async getInstitutionAnalytics(institutionId?: string) {
    if (!institutionId) {
      throw new ForbiddenException('Admin is not linked to an institution');
    }

    const [
      totalStudents,
      totalCertificates,
      activeCertificates,
      revokedCertificates,
      pendingCertificates,
      certIds,
      recentCertificates,
      allCertDates,
    ] = await Promise.all([
      this.prisma.student.count({ where: { institutionId } }),
      this.prisma.certificate.count({ where: { institutionId } }),
      this.prisma.certificate.count({
        where: { institutionId, status: CertificateStatus.ACTIVE },
      }),
      this.prisma.certificate.count({
        where: { institutionId, status: CertificateStatus.REVOKED },
      }),
      this.prisma.certificate.count({
        where: { institutionId, status: CertificateStatus.PENDING },
      }),
      this.prisma.certificate.findMany({
        where: { institutionId },
        select: { certificateId: true },
      }),
      this.prisma.certificate.findMany({
        where: { institutionId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          student: { select: { studentNumber: true, user: { select: { name: true } } } },
        },
      }),
      this.prisma.certificate.findMany({
        where: { institutionId },
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const idList = certIds.map(c => c.certificateId);
    const totalVerifications =
      idList.length > 0
        ? await this.prisma.verificationLog.count({
            where: { certificateId: { in: idList } },
          })
        : 0;

    return {
      totalStudents,
      totalCertificates,
      activeCertificates,
      revokedCertificates,
      pendingCertificates,
      totalVerifications,
      recentCertificates,
      issuanceTrend: this.buildTrend(allCertDates.map(c => c.createdAt)),
    };
  }

  async getV3Intelligence(institutionId?: string) {
    const certWhere = institutionId ? { institutionId } : {};
    const batchWhere = institutionId ? { institutionId } : {};

    const [statusGroups, verificationGroups, batchCount, issuerCount, shareCount] =
      await Promise.all([
        this.prisma.certificate.groupBy({
          by: ['status'],
          where: certWhere,
          _count: { status: true },
        }),
        this.prisma.verificationLog.groupBy({
          by: ['verificationResult'],
          _count: { verificationResult: true },
        }),
        this.prisma.credentialBatch.count({ where: batchWhere }),
        this.prisma.issuer.count({ where: institutionId ? { institutionId } : {} }),
        this.prisma.credentialShareToken.count(),
      ]);

    return {
      statusBreakdown: statusGroups.map(g => ({ status: g.status, count: g._count.status })),
      verificationBreakdown: verificationGroups.map(g => ({
        result: g.verificationResult,
        count: g._count.verificationResult,
      })),
      totalBatches: batchCount,
      totalIssuers: issuerCount,
      totalSelectiveShares: shareCount,
    };
  }

  private buildTrend(dates: Date[]) {
    const counts = new Map<string, number>();
    for (const date of dates) {
      const key = date.toISOString().split('T')[0];
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([date, count]) => ({ date, count }));
  }
}

