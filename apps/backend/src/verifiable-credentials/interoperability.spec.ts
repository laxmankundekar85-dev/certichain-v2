import { createHash, createPublicKey, generateKeyPairSync, sign as edSign, verify as edVerify } from 'crypto';
import { CertificateStatus, UserRole } from '@prisma/client';
import { VerifiableCredentialsService } from './verifiable-credentials.service';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function independentDecodeBase58Btc(val: string): Buffer {
  if (!val.startsWith('z')) throw new Error('Not multibase base58btc');
  const str = val.slice(1);
  let num = 0n;
  for (const ch of str) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid base58 char');
    num = num * 58n + BigInt(idx);
  }
  let hex = num.toString(16);
  if (hex.length % 2 !== 0) hex = '0' + hex;
  const raw = num === 0n ? Buffer.alloc(0) : Buffer.from(hex, 'hex');
  let zeros = 0;
  for (const ch of str) {
    if (ch === '1') zeros++;
    else break;
  }
  return Buffer.concat([Buffer.alloc(zeros), raw]);
}

function independentJcs(val: unknown): string {
  if (Array.isArray(val)) return '[' + val.map(independentJcs).join(',') + ']';
  if (val && typeof val === 'object') {
    const keys = Object.keys(val as Record<string, unknown>)
      .filter(k => (val as Record<string, unknown>)[k] !== undefined)
      .sort();
    return (
      '{' +
      keys.map(k => JSON.stringify(k) + ':' + independentJcs((val as Record<string, unknown>)[k])).join(',') +
      '}'
    );
  }
  return JSON.stringify(val);
}

describe('Independent W3C eddsa-jcs-2022 & IETF SD-JWT Interoperability', () => {
  const prisma: any = {
    certificate: { findFirst: jest.fn(), findUnique: jest.fn() },
    credentialShareToken: { create: jest.fn() },
  };
  const config: any = { get: jest.fn((_k: string, d?: any) => d) };
  const audit: any = { log: jest.fn() };
  const service = new VerifiableCredentialsService(prisma, config, audit);

  const studentUser: any = {
    id: 'u-1',
    email: 'stu@tech.edu',
    name: 'Aarav',
    role: UserRole.STUDENT,
    studentId: 'stu-1',
    institutionId: 'inst-1',
  };

  const baseCert = {
    id: 'db-1',
    certificateId: 'CERT-INTEROP-1',
    studentId: 'stu-1',
    institutionId: 'inst-1',
    courseName: 'Computer Science',
    grade: 'A',
    certificateType: 'DEGREE',
    certificateHash: 'd'.repeat(64),
    issueDate: new Date('2026-05-01T00:00:00Z'),
    expiresAt: null,
    status: CertificateStatus.ACTIVE,
    institution: { id: 'inst-1', name: 'Tech Univ' },
    student: { id: 'stu-1', studentNumber: 'STU1', user: { name: 'Aarav' } },
    credentialType: { name: 'Degree Certificate' },
  };

  it('independently verifies eddsa-jcs-2022 W3C VC using only DID Document publicKeyJwk', async () => {
    prisma.certificate.findFirst.mockResolvedValue(baseCert);
    const vc: any = await service.issueW3cCredential('CERT-INTEROP-1', studentUser);
    const didDoc = service.getDidDocument();
    const pubKey = createPublicKey({
      key: didDoc.verificationMethod[0].publicKeyJwk as any,
      format: 'jwk',
    });

    expect(vc['@context']).toContain('https://w3id.org/security/data-integrity/v2');
    expect(vc.proof.type).toBe('DataIntegrityProof');
    expect(vc.proof.cryptosuite).toBe('eddsa-jcs-2022');
    expect(vc.proof.proofValue.startsWith('z')).toBe(true);

    const unsecured = { ...vc };
    delete unsecured.proof;
    const proofCfg: Record<string, unknown> = { '@context': vc['@context'], ...vc.proof };
    delete proofCfg.proofValue;

    const proofHash = createHash('sha256').update(independentJcs(proofCfg), 'utf-8').digest();
    const docHash = createHash('sha256').update(independentJcs(unsecured), 'utf-8').digest();
    const sigBytes = independentDecodeBase58Btc(vc.proof.proofValue);

    const valid = edVerify(null, Buffer.concat([proofHash, docHash]), pubKey, sigBytes);
    expect(valid).toBe(true);
  });

  it('independently verifies IETF SD-JWT structure, _sd SHA-256 digests, and EdDSA signature', async () => {
    prisma.certificate.findFirst.mockResolvedValue(baseCert);
    prisma.credentialShareToken.create.mockResolvedValue({ id: 's-1' });

    const share = await service.createSelectiveDisclosureShare(
      { certificateId: 'CERT-INTEROP-1', disclosedFields: ['studentName', 'courseName'] },
      studentUser,
    );

    const didDoc = service.getDidDocument();
    const pubKey = createPublicKey({
      key: didDoc.verificationMethod[0].publicKeyJwk as any,
      format: 'jwk',
    });

    const parts = share.sdJwtPresentation.split('~').filter(Boolean);
    expect(parts).toHaveLength(3); // jwt + 2 disclosures
    const [jwt, ...disclosures] = parts;
    const [hB64, pB64, sB64] = jwt.split('.');

    const header = JSON.parse(Buffer.from(hB64, 'base64url').toString('utf-8'));
    const payload = JSON.parse(Buffer.from(pB64, 'base64url').toString('utf-8'));

    expect(header.alg).toBe('EdDSA');
    expect(header.typ).toBe('vc+sd-jwt');
    expect(payload._sd_alg).toBe('sha-256');
    expect(
      edVerify(null, Buffer.from(`${hB64}.${pB64}`, 'utf-8'), pubKey, Buffer.from(sB64, 'base64url')),
    ).toBe(true);

    for (const d of disclosures) {
      const digest = createHash('sha256').update(d, 'utf-8').digest('base64url');
      expect(payload._sd).toContain(digest);
      const [salt, key, value] = JSON.parse(Buffer.from(d, 'base64url').toString('utf-8'));
      expect(typeof salt).toBe('string');
      expect(salt.length).toBeGreaterThanOrEqual(16);
      expect(['studentName', 'courseName']).toContain(key);
      expect(value).toBeDefined();
    }
  });

  it('validates SD-JWT kb+jwt holder binding, nonce, audience, sd_hash, and replay protection', async () => {
    prisma.certificate.findFirst.mockResolvedValue(baseCert);
    prisma.certificate.findUnique.mockResolvedValue({ status: CertificateStatus.ACTIVE, expiresAt: null });
    prisma.credentialShareToken.create.mockResolvedValue({ id: 's-kb-1' });

    const holder = generateKeyPairSync('ed25519');
    const holderJwk = holder.publicKey.export({ format: 'jwk' }) as Record<string, unknown>;

    const share = await service.createSelectiveDisclosureShare(
      {
        certificateId: 'CERT-INTEROP-1',
        disclosedFields: ['studentName'],
        holderPublicKeyJwk: holderJwk,
      },
      studentUser,
    );

    const sdHash = createHash('sha256').update(share.sdJwtPresentation, 'utf-8').digest('base64url');
    const kbHeader = Buffer.from(JSON.stringify({ typ: 'kb+jwt', alg: 'EdDSA' })).toString('base64url');
    const kbPayload = Buffer.from(
      JSON.stringify({
        nonce: 'nonce-123',
        aud: 'https://employer.example.com',
        iat: Math.floor(Date.now() / 1000),
        sd_hash: sdHash,
      }),
    ).toString('base64url');
    const kbSig = edSign(null, Buffer.from(`${kbHeader}.${kbPayload}`, 'utf-8'), holder.privateKey).toString(
      'base64url',
    );
    const fullWithKb = `${share.sdJwtPresentation}${kbHeader}.${kbPayload}.${kbSig}`;

    const okRes: any = await service.verifySdJwtPresentation(fullWithKb, {
      expectedNonce: 'nonce-123',
      expectedAudience: 'https://employer.example.com',
    });
    expect(okRes.valid).toBe(true);
    expect(okRes.keyBindingVerified).toBe(true);

    // Replay must fail
    const replayRes: any = await service.verifySdJwtPresentation(fullWithKb, {
      expectedNonce: 'nonce-123',
      expectedAudience: 'https://employer.example.com',
    });
    expect(replayRes.valid).toBe(false);
    expect(replayRes.reason).toContain('replay');

    // Wrong nonce must fail
    const badNonce = await service.verifySdJwtPresentation(fullWithKb, {
      expectedNonce: 'wrong-nonce',
      expectedAudience: 'https://employer.example.com',
    });
    expect(badNonce.valid).toBe(false);
  });
});

