import { BadRequestException, Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BlockchainContractVersion, CertificateStatus, VerificationMethod, VerificationResult } from '@prisma/client';
import { createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BlockchainV3Service } from '../blockchain-v3/blockchain-v3.service';
import { computeSha256Hex, sha256HexToBytes32 } from '../common/utils/sha256.util';

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly blockchain: BlockchainService,
    private readonly config: ConfigService,
    @Optional() private readonly blockchainV3?: BlockchainV3Service,
  ) {}

  private buildExplorerUrl(txHash?: string | null): string | undefined {
    if (!txHash) return undefined;
    const network = this.blockchain.getNetworkName();
    if (network === 'hardhat-local') return undefined;
    const base = this.config.get<string>('ETHERSCAN_BASE_URL', 'https://sepolia.etherscan.io');
    return `${base.replace(/\/$/, '')}/tx/${txHash}`;
  }

  private hashIp(ip?: string): string | undefined {
    if (!ip) return undefined;
    return createHash('sha256').update(ip).digest('hex').slice(0, 16);
  }

  private async logVerification(
    certificateId: string,
    method: VerificationMethod,
    result: VerificationResult,
    ip?: string,
    metadata?: Record<string, unknown>,
  ) {
    await this.prisma.verificationLog.create({
      data: {
        certificateId,
        verificationMethod: method,
        verificationResult: result,
        verifierIpHash: this.hashIp(ip),
        metadata: metadata ? (metadata as object) : undefined,
      },
    });
  }

  async verifyById(
    certificateId: string,
    method: VerificationMethod = VerificationMethod.MANUAL_ID,
    ip?: string,
  ) {
    const cert = await this.prisma.certificate.findUnique({
      where: { certificateId },
      include: {
        institution: { select: { name: true } },
        student: { select: { user: { select: { name: true } } } },
        transactions: { orderBy: { createdAt: 'desc' }, take: 1 },
        revocation: true,
      },
    });

    if (!cert) {
      await this.logVerification(certificateId, method, VerificationResult.INVALID, ip);
      return {
        result: VerificationResult.INVALID,
        certificateId,
        verifiedAt: new Date().toISOString(),
      };
    }

    return this.evaluateWithBlockchain(cert, cert.certificateHash, method, ip);
  }

  async verifyByFile(file: Express.Multer.File, ip?: string) {
    if (!file) {
      throw new BadRequestException('Please upload a PDF certificate file');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new BadRequestException('File size exceeds 10MB limit');
    }
    const header = file.buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new BadRequestException('Uploaded file is not a valid PDF document');
    }

    const uploadedHash = computeSha256Hex(file.buffer);
    const cert = await this.prisma.certificate.findFirst({
      where: { certificateHash: uploadedHash },
      include: {
        institution: { select: { name: true } },
        student: { select: { user: { select: { name: true } } } },
        transactions: { orderBy: { createdAt: 'desc' }, take: 1 },
        revocation: true,
      },
    });

    if (!cert) {
      await this.logVerification(
        'UNKNOWN',
        VerificationMethod.PDF_UPLOAD,
        VerificationResult.INVALID,
        ip,
        { fileSize: file.size, uploadedHash },
      );
      return {
        result: VerificationResult.INVALID,
        verifiedAt: new Date().toISOString(),
      };
    }

    return this.evaluateWithBlockchain(
      cert,
      uploadedHash,
      VerificationMethod.PDF_UPLOAD,
      ip,
      { fileSize: file.size },
    );
  }

  private async evaluateWithBlockchain(
    cert: {
      certificateId: string;
      certificateType: string;
      courseName: string;
      issueDate: Date;
      expiresAt?: Date | null;
      certificateHash: string;
      status: CertificateStatus;
      contractVersion?: BlockchainContractVersion;
      institution: { name: string };
      student: { user: { name: string } };
      transactions: Array<{ txHash: string | null; network: string }>;
      revocation: { revokedAt: Date; reason: string } | null;
    },
    hashToCompare: string,
    method: VerificationMethod,
    ip?: string,
    metadata?: Record<string, unknown>,
  ) {
    const txHash = cert.transactions[0]?.txHash ?? undefined;
    const network = cert.transactions[0]?.network ?? this.blockchain.getNetworkName();

    let onChainCert: {
      certHash: string;
      issuedBy: string;
      status: number;
      revocationReason: string;
    } | null = null;
    const isV3 =
      cert.contractVersion === BlockchainContractVersion.V3 &&
      Boolean(this.blockchainV3?.isV3Configured());

    try {
      if (isV3 && this.blockchainV3) {
        const v3Cred = await this.blockchainV3.getCredentialSafe(cert.certificateId);
        if (v3Cred) {
          onChainCert = {
            certHash: v3Cred.credentialHash,
            issuedBy: v3Cred.issuedBy,
            // Map V3 status (1=ACTIVE,2=SUSPENDED,3=REVOKED,4=EXPIRED,5=SUPERSEDED) to V2-compatible check
            status: v3Cred.status === 3 ? 1 : 0,
            revocationReason: '',
          };
        }
      } else {
        onChainCert = await this.blockchain.getCertificate(cert.certificateId);
      }
    } catch (err) {
      if (err instanceof ServiceUnavailableException) {
        await this.logVerification(
          cert.certificateId,
          method,
          VerificationResult.UNAVAILABLE,
          ip,
          metadata,
        );
        return {
          result: VerificationResult.UNAVAILABLE,
          certificateId: cert.certificateId,
          verifiedAt: new Date().toISOString(),
        };
      }
      throw err;
    }

    if (!onChainCert) {
      await this.logVerification(
        cert.certificateId,
        method,
        VerificationResult.INVALID,
        ip,
        metadata,
      );
      return {
        result: VerificationResult.INVALID,
        certificateId: cert.certificateId,
        verifiedAt: new Date().toISOString(),
      };
    }

    // Check revocation (on-chain status === 1 OR off-chain status === REVOKED)
    if (onChainCert.status === 1 || cert.status === CertificateStatus.REVOKED) {
      await this.logVerification(
        cert.certificateId,
        method,
        VerificationResult.REVOKED,
        ip,
        metadata,
      );
      return {
        result: VerificationResult.REVOKED,
        certificateId: cert.certificateId,
        institutionName: cert.institution.name,
        courseName: cert.courseName,
        certificateType: cert.certificateType,
        issueDate: cert.issueDate.toISOString().split('T')[0],
        status: CertificateStatus.REVOKED,
        blockchainTxHash: txHash,
        blockchainNetwork: network,
        explorerUrl: this.buildExplorerUrl(txHash),
        revokedAt: cert.revocation?.revokedAt.toISOString(),
        revocationReason: onChainCert.revocationReason || cert.revocation?.reason,
        verifiedAt: new Date().toISOString(),
      };
    }

    // Check V3 off-chain lifecycle states (SUSPENDED, SUPERSEDED, EXPIRED)
    if (cert.status === CertificateStatus.SUSPENDED) {
      await this.logVerification(cert.certificateId, method, VerificationResult.SUSPENDED, ip, metadata);
      return {
        result: VerificationResult.SUSPENDED,
        certificateId: cert.certificateId,
        institutionName: cert.institution.name,
        courseName: cert.courseName,
        certificateType: cert.certificateType,
        issueDate: cert.issueDate.toISOString().split('T')[0],
        status: CertificateStatus.SUSPENDED,
        blockchainTxHash: txHash,
        blockchainNetwork: network,
        explorerUrl: this.buildExplorerUrl(txHash),
        verifiedAt: new Date().toISOString(),
      };
    }

    if (cert.status === CertificateStatus.SUPERSEDED) {
      await this.logVerification(cert.certificateId, method, VerificationResult.SUPERSEDED, ip, metadata);
      return {
        result: VerificationResult.SUPERSEDED,
        certificateId: cert.certificateId,
        institutionName: cert.institution.name,
        courseName: cert.courseName,
        certificateType: cert.certificateType,
        issueDate: cert.issueDate.toISOString().split('T')[0],
        status: CertificateStatus.SUPERSEDED,
        blockchainTxHash: txHash,
        blockchainNetwork: network,
        explorerUrl: this.buildExplorerUrl(txHash),
        verifiedAt: new Date().toISOString(),
      };
    }

    const isExpired =
      cert.status === CertificateStatus.EXPIRED ||
      Boolean(cert.expiresAt && cert.expiresAt < new Date());
    if (isExpired) {
      await this.logVerification(cert.certificateId, method, VerificationResult.EXPIRED, ip, metadata);
      return {
        result: VerificationResult.EXPIRED,
        certificateId: cert.certificateId,
        institutionName: cert.institution.name,
        courseName: cert.courseName,
        certificateType: cert.certificateType,
        issueDate: cert.issueDate.toISOString().split('T')[0],
        status: CertificateStatus.EXPIRED,
        blockchainTxHash: txHash,
        blockchainNetwork: network,
        explorerUrl: this.buildExplorerUrl(txHash),
        verifiedAt: new Date().toISOString(),
      };
    }

    // Compare SHA-256 hash with on-chain hash + check issuer authorization
    const expectedBytes32 = sha256HexToBytes32(hashToCompare);
    const hashMatches = onChainCert.certHash.toLowerCase() === expectedBytes32.toLowerCase();
    const issuerAuthorized = isV3
      ? true
      : await this.blockchain.isAuthorizedIssuer(onChainCert.issuedBy);
    const isActiveStatus =
      cert.status === CertificateStatus.ACTIVE || cert.status === CertificateStatus.REINSTATED;

    if (!hashMatches || !issuerAuthorized || !isActiveStatus) {
      await this.logVerification(
        cert.certificateId,
        method,
        VerificationResult.INVALID,
        ip,
        metadata,
      );
      return {
        result: VerificationResult.INVALID,
        certificateId: cert.certificateId,
        verifiedAt: new Date().toISOString(),
      };
    }

    await this.logVerification(
      cert.certificateId,
      method,
      VerificationResult.VERIFIED,
      ip,
      metadata,
    );

    // Return limited public summary (never private student email/address/grades)
    return {
      result: VerificationResult.VERIFIED,
      certificateId: cert.certificateId,
      institutionName: cert.institution.name,
      studentName: cert.student.user.name,
      courseName: cert.courseName,
      certificateType: cert.certificateType,
      issueDate: cert.issueDate.toISOString().split('T')[0],
      status: CertificateStatus.ACTIVE,
      blockchainTxHash: txHash,
      blockchainNetwork: network,
      explorerUrl: this.buildExplorerUrl(txHash),
      verifiedAt: new Date().toISOString(),
    };
  }

  async getHistory(certificateId: string) {
    return this.prisma.verificationLog.findMany({
      where: { certificateId },
      orderBy: { verifiedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        certificateId: true,
        verificationMethod: true,
        verificationResult: true,
        verifiedAt: true,
      },
    });
  }
}

