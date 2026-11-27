import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CertificateStatus, UserRole } from '@prisma/client';
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  KeyObject,
  randomBytes,
  sign as edSign,
  verify as edVerify,
} from 'crypto';
import { AuthUser } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { computeSha256Hex } from '../common/utils/sha256.util';
import { CreateSdPresentationDto } from './dto/vc.dto';

function sortKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      out[k] = sortKeysDeep((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

function toBase64Url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

function sha256Base64Url(input: string): string {
  return createHash('sha256').update(input, 'utf-8').digest('base64url');
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeMultibaseBase58Btc(buf: Buffer): string {
  let num = BigInt('0x' + (buf.toString('hex') || '0'));
  let encoded = '';
  while (num > 0n) {
    encoded = BASE58_ALPHABET[Number(num % 58n)] + encoded;
    num /= 58n;
  }
  for (const byte of buf) {
    if (byte === 0) encoded = '1' + encoded;
    else break;
  }
  return 'z' + encoded;
}

function decodeMultibaseBase58Btc(val: string): Buffer {
  if (!val.startsWith('z')) {
    throw new Error('Expected multibase base58btc (z-prefixed) proofValue');
  }
  const str = val.slice(1);
  let num = 0n;
  for (const ch of str) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid base58btc character');
    num = num * 58n + BigInt(idx);
  }
  let hex = num.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  const raw = num === 0n ? Buffer.alloc(0) : Buffer.from(hex, 'hex');
  let leadingZeros = 0;
  for (const ch of str) {
    if (ch === '1') leadingZeros++;
    else break;
  }
  return Buffer.concat([Buffer.alloc(leadingZeros), raw]);
}

@Injectable()
export class VerifiableCredentialsService {
  private readonly privateKey: KeyObject;
  private readonly publicKey: KeyObject;
  private readonly issuerDid: string;
  private readonly verificationMethod: string;
  private readonly usingDedicatedKey: boolean;
  private readonly usedKbJwtHashes = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {
    this.issuerDid = this.config.get<string>('VC_ISSUER_DID', 'did:web:certichain.edu');
    this.verificationMethod = `${this.issuerDid}#ed25519-key-1`;

    const configuredPem = this.config.get<string>('VC_ED25519_PRIVATE_KEY');
    if (configuredPem) {
      this.privateKey = createPrivateKey(configuredPem.replace(/\\n/g, '\n'));
      this.publicKey = createPublicKey(this.privateKey);
      this.usingDedicatedKey = true;
    } else {
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw new Error('VC_ED25519_PRIVATE_KEY must be configured in production');
      }
      this.usingDedicatedKey = false;
      // Dev/test deterministic Ed25519 fallback (never reuse in production without VC_ED25519_PRIVATE_KEY)
      const seedMaterial = this.config.get<string>(
        'JWT_ACCESS_SECRET',
        'certichain-dev-ed25519-seed-32-bytes',
      );
      const seed = createHash('sha256').update(`vc-signing:${seedMaterial}`).digest();
      const pkcs8Prefix = Buffer.from('302e020100300506032b657004220420', 'hex');
      const pkcs8Der = Buffer.concat([pkcs8Prefix, seed]);
      try {
        this.privateKey = createPrivateKey({ key: pkcs8Der, format: 'der', type: 'pkcs8' });
        this.publicKey = createPublicKey(this.privateKey);
      } catch {
        const pair = generateKeyPairSync('ed25519');
        this.privateKey = pair.privateKey;
        this.publicKey = pair.publicKey;
      }
    }
  }

  getDidDocument() {
    const jwk = this.publicKey.export({ format: 'jwk' });
    return {
      '@context': ['https://www.w3.org/ns/did/v1', 'https://w3id.org/security/suites/ed25519-2020/v1'],
      id: this.issuerDid,
      verificationMethod: [
        {
          id: this.verificationMethod,
          type: 'Ed25519VerificationKey2020',
          controller: this.issuerDid,
          publicKeyJwk: jwk,
        },
      ],
      assertionMethod: [this.verificationMethod],
    };
  }

  async issueW3cCredential(certificateId: string, requester: AuthUser) {
    const cert = await this.loadAccessibleCert(certificateId, requester);
    const created = new Date().toISOString();

    const unsignedVc: Record<string, unknown> = {
      '@context': [
        'https://www.w3.org/2018/credentials/v1',
        'https://w3id.org/security/data-integrity/v2',
      ],
      id: `urn:certichain:vc:${cert.certificateId}`,
      type: ['VerifiableCredential', 'AcademicCredential'],
      issuer: {
        id: this.issuerDid,
        name: cert.institution.name,
      },
      issuanceDate: cert.issueDate.toISOString(),
      ...(cert.expiresAt ? { expirationDate: cert.expiresAt.toISOString() } : {}),
      credentialSubject: {
        id: `did:certichain:student:${cert.student.studentNumber}`,
        studentName: cert.student.user.name,
        studentNumber: cert.student.studentNumber,
        courseName: cert.courseName,
        grade: cert.grade ?? undefined,
        credentialType: cert.credentialType?.name ?? cert.certificateType,
        certificateId: cert.certificateId,
        certificateHash: cert.certificateHash,
        institutionName: cert.institution.name,
      },
    };

    const proofConfig = {
      '@context': unsignedVc['@context'],
      type: 'DataIntegrityProof',
      cryptosuite: 'eddsa-jcs-2022',
      created,
      verificationMethod: this.verificationMethod,
      proofPurpose: 'assertionMethod',
    };

    const proofHash = createHash('sha256')
      .update(JSON.stringify(sortKeysDeep(proofConfig)), 'utf-8')
      .digest();
    const docHash = createHash('sha256')
      .update(JSON.stringify(sortKeysDeep(unsignedVc)), 'utf-8')
      .digest();
    const hashData = Buffer.concat([proofHash, docHash]);
    const sigBytes = edSign(null, hashData, this.privateKey);
    const sigMultibase = encodeMultibaseBase58Btc(sigBytes);

    const { ['@context']: _omitCtx, ...publicProofConfig } = proofConfig;
    return {
      ...unsignedVc,
      proof: {
        ...publicProofConfig,
        proofValue: sigMultibase,
      },
    };
  }

  async verifyW3cCredential(vc: Record<string, unknown>) {
    const proof = vc.proof as Record<string, unknown> | undefined;
    if (!proof || typeof proof.proofValue !== 'string') {
      return { valid: false, reason: 'Missing DataIntegrityProof proofValue' };
    }

    const unsigned = { ...vc };
    delete unsigned.proof;
    const proofConfig: Record<string, unknown> = {
      '@context': unsigned['@context'],
      ...proof,
    };
    delete proofConfig.proofValue;

    const proofHash = createHash('sha256')
      .update(JSON.stringify(sortKeysDeep(proofConfig)), 'utf-8')
      .digest();
    const docHash = createHash('sha256')
      .update(JSON.stringify(sortKeysDeep(unsigned)), 'utf-8')
      .digest();
    const hashData = Buffer.concat([proofHash, docHash]);

    let signatureValid = false;
    try {
      const sigBytes = decodeMultibaseBase58Btc(proof.proofValue);
      signatureValid = edVerify(null, hashData, this.publicKey, sigBytes);
    } catch {
      signatureValid = false;
    }

    if (!signatureValid) {
      return { valid: false, reason: 'Cryptographic signature verification failed' };
    }

    if (typeof vc.expirationDate === 'string' && new Date(vc.expirationDate) < new Date()) {
      return { valid: false, reason: 'Credential has expired' };
    }

    const subject = (vc.credentialSubject ?? {}) as Record<string, unknown>;
    const certId = typeof subject.certificateId === 'string' ? subject.certificateId : null;
    let statusCheck = 'UNKNOWN';
    if (certId) {
      const dbCert = await this.prisma.certificate.findUnique({
        where: { certificateId: certId },
        select: { status: true, expiresAt: true },
      });
      if (!dbCert) {
        return { valid: false, reason: 'Credential not found in registry' };
      }
      if (
        dbCert.status === CertificateStatus.REVOKED ||
        dbCert.status === CertificateStatus.SUSPENDED ||
        dbCert.status === CertificateStatus.SUPERSEDED ||
        dbCert.status === CertificateStatus.EXPIRED ||
        (dbCert.expiresAt && dbCert.expiresAt < new Date())
      ) {
        return { valid: false, reason: `Credential status is ${dbCert.status}` };
      }
      statusCheck = dbCert.status;
    }

    return {
      valid: true,
      verificationMethod: proof.verificationMethod,
      registryStatus: statusCheck,
      credentialSubject: subject,
    };
  }

  /**
   * IETF SD-JWT selective disclosure presentation + shareable consent token.
   */
  async createSelectiveDisclosureShare(dto: CreateSdPresentationDto, requester: AuthUser) {
    const cert = await this.loadAccessibleCert(dto.certificateId, requester);
    if (
      cert.status !== CertificateStatus.ACTIVE &&
      cert.status !== CertificateStatus.REINSTATED
    ) {
      throw new BadRequestException(`Cannot share credential in ${cert.status} state`);
    }

    const allClaims: Record<string, unknown> = {
      certificateId: cert.certificateId,
      studentName: cert.student.user.name,
      studentNumber: cert.student.studentNumber,
      courseName: cert.courseName,
      grade: cert.grade ?? 'N/A',
      issueDate: cert.issueDate.toISOString().split('T')[0],
      expiresAt: cert.expiresAt ? cert.expiresAt.toISOString().split('T')[0] : null,
      institutionName: cert.institution.name,
      credentialType: cert.credentialType?.name ?? cert.certificateType,
      certificateHash: cert.certificateHash,
    };

    const sdDigests: string[] = [];
    const disclosureByKey = new Map<string, string>();

    for (const [k, v] of Object.entries(allClaims)) {
      const salt = randomBytes(16).toString('base64url');
      const encoded = toBase64Url(JSON.stringify([salt, k, v]));
      const digest = sha256Base64Url(encoded);
      sdDigests.push(digest);
      disclosureByKey.set(k, encoded);
    }

    const expSeconds = Math.floor(Date.now() / 1000) + (dto.expiresInHours ?? 168) * 3600;
    const header = toBase64Url(
      JSON.stringify({ alg: 'EdDSA', typ: 'vc+sd-jwt', kid: this.verificationMethod }),
    );
    const payload = toBase64Url(
      JSON.stringify({
        iss: this.issuerDid,
        sub: cert.certificateId,
        iat: Math.floor(Date.now() / 1000),
        exp: expSeconds,
        _sd_alg: 'sha-256',
        _sd: sdDigests,
        ...(dto.holderPublicKeyJwk ? { cnf: { jwk: dto.holderPublicKeyJwk } } : {}),
      }),
    );

    const signingInput = `${header}.${payload}`;
    const jwtSig = edSign(null, Buffer.from(signingInput, 'utf-8'), this.privateKey).toString(
      'base64url',
    );
    const jwt = `${signingInput}.${jwtSig}`;

    const selectedDisclosures = dto.disclosedFields
      .map(f => disclosureByKey.get(f))
      .filter((d): d is string => Boolean(d));

    if (selectedDisclosures.length === 0) {
      throw new BadRequestException('At least one valid claim must be selected for disclosure');
    }

    const sdJwtPresentation = `${jwt}~${selectedDisclosures.join('~')}~`;
    const rawShareToken = randomBytes(24).toString('hex');
    const tokenHash = computeSha256Hex(Buffer.from(rawShareToken, 'utf-8'));
    const expiresAt = new Date(expSeconds * 1000);

    const share = await this.prisma.credentialShareToken.create({
      data: {
        certificateId: cert.certificateId,
        studentId: cert.studentId,
        tokenHash,
        disclosedFields: dto.disclosedFields,
        sdJwtPresentation,
        recipientEmail: dto.recipientEmail?.toLowerCase() ?? null,
        expiresAt,
      },
    });

    await this.audit.log({
      actorUserId: requester.id,
      action: 'CREDENTIAL_SD_SHARE_CREATED',
      entityType: 'CredentialShareToken',
      entityId: share.id,
      metadata: { certificateId: cert.certificateId, disclosedCount: selectedDisclosures.length },
    });

    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');
    return {
      shareId: share.id,
      shareToken: rawShareToken,
      shareUrl: `${frontendUrl.replace(/\/$/, '')}/share/${rawShareToken}`,
      sdJwtPresentation,
      disclosedFields: dto.disclosedFields,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async verifySdJwtPresentation(
    presentation: string,
    opts?: { expectedNonce?: string; expectedAudience?: string },
  ) {
    const hasTrailingTilde = presentation.endsWith('~');
    const rawSegments = presentation.split('~');
    const kbJwt = !hasTrailingTilde && rawSegments.length >= 3 ? rawSegments.pop() : undefined;
    const parts = rawSegments.filter(Boolean);
    if (parts.length < 2) {
      return { valid: false, reason: 'Invalid SD-JWT presentation format' };
    }

    const [jwt, ...disclosures] = parts;
    const sdJwtWithoutKb = `${jwt}~${disclosures.join('~')}~`;
    const jwtParts = jwt.split('.');
    if (jwtParts.length !== 3) {
      return { valid: false, reason: 'Invalid JWT structure' };
    }

    const [headerB64, payloadB64, sigB64] = jwtParts;
    let sigOk = false;
    try {
      sigOk = edVerify(
        null,
        Buffer.from(`${headerB64}.${payloadB64}`, 'utf-8'),
        this.publicKey,
        Buffer.from(sigB64, 'base64url'),
      );
    } catch {
      sigOk = false;
    }

    if (!sigOk) {
      return { valid: false, reason: 'SD-JWT issuer signature is invalid' };
    }

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      iss: string;
      sub: string;
      exp: number;
      _sd: string[];
      cnf?: { jwk?: Record<string, unknown> };
    };

    if (payload.exp && payload.exp * 1000 < Date.now()) {
      return { valid: false, reason: 'SD-JWT presentation has expired' };
    }

    let keyBindingVerified = false;
    if (payload.cnf?.jwk || opts?.expectedNonce || opts?.expectedAudience) {
      if (!kbJwt) {
        return { valid: false, reason: 'Missing required kb-jwt holder binding proof' };
      }
      if (!payload.cnf?.jwk) {
        return { valid: false, reason: 'Issuer SD-JWT missing cnf.jwk for holder key binding' };
      }
      const kbCheck = this.verifyKbJwt(kbJwt, sdJwtWithoutKb, payload.cnf.jwk, opts);
      if (!kbCheck.valid) {
        return { valid: false, reason: kbCheck.reason };
      }
      keyBindingVerified = true;
    }

    const allowedDigests = new Set(payload._sd ?? []);
    const seenDigests = new Set<string>();
    const disclosedClaims: Record<string, unknown> = {};

    for (const d of disclosures) {
      const digest = sha256Base64Url(d);
      if (!allowedDigests.has(digest)) {
        return { valid: false, reason: 'Disclosure digest mismatch — possible tampering' };
      }
      if (seenDigests.has(digest)) {
        return { valid: false, reason: 'Duplicate disclosure detected in presentation' };
      }
      seenDigests.add(digest);
      const parsed = JSON.parse(Buffer.from(d, 'base64url').toString('utf-8')) as [
        string,
        string,
        unknown,
      ];
      if (['__proto__', 'constructor', 'prototype'].includes(parsed[1])) {
        return { valid: false, reason: 'Disallowed claim key in disclosure' };
      }
      disclosedClaims[parsed[1]] = parsed[2];
    }

    const cert = await this.prisma.certificate.findUnique({
      where: { certificateId: payload.sub },
      select: { status: true, expiresAt: true },
    });
    if (!cert) {
      return { valid: false, reason: 'Underlying credential not found' };
    }
    if (
      cert.status === CertificateStatus.REVOKED ||
      cert.status === CertificateStatus.SUSPENDED ||
      cert.status === CertificateStatus.SUPERSEDED ||
      cert.status === CertificateStatus.EXPIRED ||
      (cert.expiresAt && cert.expiresAt < new Date())
    ) {
      return { valid: false, reason: `Underlying credential is ${cert.status}` };
    }

    return {
      valid: true,
      issuer: payload.iss,
      certificateId: payload.sub,
      registryStatus: cert.status,
      keyBindingVerified,
      disclosedClaims,
      hiddenClaimsCount: Math.max(0, allowedDigests.size - Object.keys(disclosedClaims).length),
    };
  }

  private verifyKbJwt(
    kbJwt: string,
    sdJwtWithoutKb: string,
    holderJwk: Record<string, unknown>,
    opts?: { expectedNonce?: string; expectedAudience?: string },
  ): { valid: boolean; reason?: string } {
    const kbParts = kbJwt.split('.');
    if (kbParts.length !== 3) {
      return { valid: false, reason: 'Invalid kb-jwt format' };
    }
    const [kbHeaderB64, kbPayloadB64, kbSigB64] = kbParts;
    try {
      const kbHeader = JSON.parse(Buffer.from(kbHeaderB64, 'base64url').toString('utf-8')) as {
        typ?: string;
        alg?: string;
      };
      if (kbHeader.typ !== 'kb+jwt' || kbHeader.alg !== 'EdDSA') {
        return { valid: false, reason: 'Invalid kb-jwt header (expected typ=kb+jwt, alg=EdDSA)' };
      }

      const holderPub = createPublicKey({ key: holderJwk as any, format: 'jwk' });
      const ok = edVerify(
        null,
        Buffer.from(`${kbHeaderB64}.${kbPayloadB64}`, 'utf-8'),
        holderPub,
        Buffer.from(kbSigB64, 'base64url'),
      );
      if (!ok) {
        return { valid: false, reason: 'kb-jwt holder signature verification failed' };
      }

      const kbPayload = JSON.parse(Buffer.from(kbPayloadB64, 'base64url').toString('utf-8')) as {
        nonce?: string;
        aud?: string;
        iat?: number;
        sd_hash?: string;
      };

      const expectedSdHash = sha256Base64Url(sdJwtWithoutKb);
      if (kbPayload.sd_hash !== expectedSdHash) {
        return { valid: false, reason: 'kb-jwt sd_hash does not match presentation' };
      }
      if (opts?.expectedNonce && kbPayload.nonce !== opts.expectedNonce) {
        return { valid: false, reason: 'kb-jwt nonce mismatch' };
      }
      if (opts?.expectedAudience && kbPayload.aud !== opts.expectedAudience) {
        return { valid: false, reason: 'kb-jwt audience mismatch' };
      }
      const nowSec = Math.floor(Date.now() / 1000);
      if (!kbPayload.iat || Math.abs(nowSec - kbPayload.iat) > 300) {
        return { valid: false, reason: 'kb-jwt iat outside 5-minute freshness window' };
      }

      const replayKey = sha256Base64Url(kbJwt);
      if (this.usedKbJwtHashes.has(replayKey)) {
        return { valid: false, reason: 'kb-jwt replay detected' };
      }
      if (this.usedKbJwtHashes.size > 10000) {
        this.usedKbJwtHashes.clear();
      }
      this.usedKbJwtHashes.add(replayKey);
      return { valid: true };
    } catch {
      return { valid: false, reason: 'Malformed kb-jwt payload or holder JWK' };
    }
  }

  async resolveShareToken(rawToken: string) {
    const tokenHash = computeSha256Hex(Buffer.from(rawToken.trim(), 'utf-8'));
    const share = await this.prisma.credentialShareToken.findUnique({
      where: { tokenHash },
    });
    if (!share) throw new NotFoundException('Share link not found');
    if (share.revokedAt) throw new BadRequestException('Share link has been revoked by the holder');
    if (share.expiresAt < new Date()) throw new BadRequestException('Share link has expired');

    await this.prisma.credentialShareToken.update({
      where: { id: share.id },
      data: { accessCount: { increment: 1 } },
    });

    const verified = await this.verifySdJwtPresentation(share.sdJwtPresentation);
    return {
      ...verified,
      expiresAt: share.expiresAt.toISOString(),
      accessCount: share.accessCount + 1,
    };
  }

  async listMyShares(user: AuthUser) {
    if (!user.studentId) return [];
    return this.prisma.credentialShareToken.findMany({
      where: { studentId: user.studentId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        certificateId: true,
        disclosedFields: true,
        recipientEmail: true,
        expiresAt: true,
        revokedAt: true,
        accessCount: true,
        createdAt: true,
      },
    });
  }

  async revokeShareToken(id: string, user: AuthUser) {
    const share = await this.prisma.credentialShareToken.findUnique({ where: { id } });
    if (!share) throw new NotFoundException('Share token not found');
    if (user.role === UserRole.STUDENT && share.studentId !== user.studentId) {
      throw new ForbiddenException('Cannot revoke another student share link');
    }
    return this.prisma.credentialShareToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  private async loadAccessibleCert(certificateId: string, requester: AuthUser) {
    const cert = await this.prisma.certificate.findFirst({
      where: { OR: [{ id: certificateId }, { certificateId }] },
      include: {
        institution: { select: { id: true, name: true } },
        student: { select: { id: true, studentNumber: true, user: { select: { name: true } } } },
        credentialType: { select: { name: true } },
      },
    });
    if (!cert) throw new NotFoundException('Certificate not found');

    if (requester.role === UserRole.STUDENT && cert.studentId !== requester.studentId) {
      throw new ForbiddenException('Students can only export or share their own credentials');
    }
    if (
      (requester.role === UserRole.INSTITUTION_ADMIN ||
        requester.role === UserRole.AUTHORIZED_ISSUER) &&
      cert.institutionId !== requester.institutionId
    ) {
      throw new ForbiddenException('Access denied to another institution credential');
    }
    return cert;
  }
}

