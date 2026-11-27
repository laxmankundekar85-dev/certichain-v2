import { expect } from 'chai';
import { ethers } from 'hardhat';
import { CertiChainRegistry } from '../../apps/backend/src/blockchain/typechain';
import { SignerWithAddress } from '@nomicfoundation/hardhat-ethers/signers';

/**
 * CertiChainRegistry — Smart Contract Tests
 * Run: npx hardhat test
 */
describe('CertiChainRegistry', function () {
  let registry: CertiChainRegistry;
  let deployer: SignerWithAddress;
  let superAdmin: SignerWithAddress;
  let issuer: SignerWithAddress;
  let unauthorized: SignerWithAddress;

  const INSTITUTION_ID = 'inst-uuid-demo-college';
  const INSTITUTION_NAME = 'Demo Engineering College';
  const CERT_ID = 'CERT-DEC-2024-ABC123';
  // sha256("test-pdf-content") — a real SHA-256 hash used as test value
  const CERT_HASH = '0x9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08' as `0x${string}`;
  const CERT_HASH_BYTES32 = ethers.zeroPadValue(
    ethers.toBeHex(CERT_HASH),
    32,
  ) as `0x${string}`;

  beforeEach(async () => {
    [deployer, superAdmin, issuer, unauthorized] = await ethers.getSigners();

    const CertiChainRegistryFactory = await ethers.getContractFactory('CertiChainRegistry');
    registry = (await CertiChainRegistryFactory.deploy(
      deployer.address,
    )) as unknown as CertiChainRegistry;
    await registry.waitForDeployment();
  });

  // ── Deployment ────────────────────────────────────────────────────
  describe('Deployment', () => {
    it('should grant SUPER_ADMIN_ROLE to deployer', async () => {
      const SUPER_ADMIN_ROLE = await registry.SUPER_ADMIN_ROLE();
      expect(await registry.hasRole(SUPER_ADMIN_ROLE, deployer.address)).to.be.true;
    });

    it('should revert if deployed with zero address', async () => {
      const Factory = await ethers.getContractFactory('CertiChainRegistry');
      await expect(Factory.deploy(ethers.ZeroAddress)).to.be.reverted;
    });
  });

  // ── Institution Registration ──────────────────────────────────────
  describe('Institution Registration', () => {
    it('should allow Super Admin to register an institution', async () => {
      await expect(
        registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address),
      )
        .to.emit(registry, 'InstitutionRegistered')
        .withArgs(
          ethers.keccak256(ethers.toUtf8Bytes(INSTITUTION_ID)),
          INSTITUTION_ID,
          INSTITUTION_NAME,
          issuer.address,
        );
    });

    it('should not allow unauthorized user to register institution', async () => {
      await expect(
        registry
          .connect(unauthorized)
          .registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address),
      ).to.be.reverted;
    });

    it('should not allow duplicate institution ID', async () => {
      await registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address);
      await expect(
        registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address),
      ).to.be.reverted;
    });

    it('should not allow zero address as admin wallet', async () => {
      await expect(
        registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, ethers.ZeroAddress),
      ).to.be.reverted;
    });
  });

  // ── Institution Approval ──────────────────────────────────────────
  describe('Institution Approval', () => {
    beforeEach(async () => {
      await registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address);
    });

    it('should allow Super Admin to approve institution', async () => {
      await expect(registry.approveInstitution(INSTITUTION_ID))
        .to.emit(registry, 'InstitutionApproved');
    });

    it('should not allow unauthorized user to approve institution', async () => {
      await expect(
        registry.connect(unauthorized).approveInstitution(INSTITUTION_ID),
      ).to.be.reverted;
    });

    it('should revert when approving non-existent institution', async () => {
      await expect(registry.approveInstitution('non-existent-id')).to.be.reverted;
    });
  });

  // ── Issuer Authorization ──────────────────────────────────────────
  describe('Issuer Authorization', () => {
    beforeEach(async () => {
      await registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address);
      await registry.approveInstitution(INSTITUTION_ID);
    });

    it('should authorize an issuer wallet', async () => {
      await expect(registry.authorizeIssuer(INSTITUTION_ID, issuer.address))
        .to.emit(registry, 'IssuerAuthorized')
        .withArgs(
          ethers.keccak256(ethers.toUtf8Bytes(INSTITUTION_ID)),
          issuer.address,
        );

      expect(await registry.isAuthorizedIssuer(issuer.address)).to.be.true;
    });

    it('should not authorize issuer for suspended institution', async () => {
      await registry.suspendInstitution(INSTITUTION_ID);
      await expect(
        registry.authorizeIssuer(INSTITUTION_ID, issuer.address),
      ).to.be.reverted;
    });
  });

  // ── Certificate Issuance ──────────────────────────────────────────
  describe('Certificate Issuance', () => {
    beforeEach(async () => {
      await registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address);
      await registry.approveInstitution(INSTITUTION_ID);
      await registry.authorizeIssuer(INSTITUTION_ID, issuer.address);
    });

    it('should allow authorized issuer to issue a certificate', async () => {
      const tx = registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID);
      await expect(tx).to.emit(registry, 'CertificateIssued');
      // Verify cert was actually stored
      const cert = await registry.getCertificate(CERT_ID);
      expect(cert.issuedBy).to.equal(issuer.address);
      expect(cert.certHash).to.equal(CERT_HASH_BYTES32);
    });

    it('should not allow unauthorized address to issue a certificate', async () => {
      await expect(
        registry.connect(unauthorized).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID),
      ).to.be.reverted;
    });

    it('should not allow duplicate certificate ID', async () => {
      await registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID);
      await expect(
        registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID),
      ).to.be.reverted;
    });

    it('should not allow zero hash', async () => {
      await expect(
        registry.connect(issuer).issueCertificate(CERT_ID, ethers.ZeroHash, INSTITUTION_ID),
      ).to.be.reverted;
    });
  });

  // ── Certificate Verification ──────────────────────────────────────
  describe('Certificate Verification', () => {
    beforeEach(async () => {
      await registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address);
      await registry.approveInstitution(INSTITUTION_ID);
      await registry.authorizeIssuer(INSTITUTION_ID, issuer.address);
      await registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID);
    });

    it('should return true for a valid unmodified certificate', async () => {
      expect(await registry.verifyCertificate(CERT_ID, CERT_HASH_BYTES32)).to.be.true;
    });

    it('should return false for a modified (wrong) hash', async () => {
      const wrongHash = ethers.keccak256(ethers.toUtf8Bytes('tampered-data')) as `0x${string}`;
      expect(await registry.verifyCertificate(CERT_ID, wrongHash)).to.be.false;
    });

    it('should return false for a non-existent certificate', async () => {
      // getCertificate reverts, but verifyCertificate returns false for safety
      expect(await registry.verifyCertificate('NON-EXISTENT', CERT_HASH_BYTES32)).to.be.false;
    });

    it('should return true for isCertificateActive on ACTIVE cert', async () => {
      expect(await registry.isCertificateActive(CERT_ID)).to.be.true;
    });

    it('should retrieve full certificate data with getCertificate', async () => {
      const cert = await registry.getCertificate(CERT_ID);
      expect(cert.institutionId).to.equal(INSTITUTION_ID);
      expect(cert.certHash).to.equal(CERT_HASH_BYTES32);
      expect(cert.issuedBy).to.equal(issuer.address);
      expect(cert.status).to.equal(0); // ACTIVE = 0
    });
  });

  // ── Certificate Revocation ────────────────────────────────────────
  describe('Certificate Revocation', () => {
    const REVOCATION_REASON = 'Academic misconduct confirmed';

    beforeEach(async () => {
      await registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address);
      await registry.approveInstitution(INSTITUTION_ID);
      await registry.authorizeIssuer(INSTITUTION_ID, issuer.address);
      await registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID);
    });

    it('should allow authorized issuer to revoke a certificate', async () => {
      await expect(
        registry.connect(issuer).revokeCertificate(CERT_ID, REVOCATION_REASON),
      )
        .to.emit(registry, 'CertificateRevoked')
        .withArgs(CERT_ID, issuer.address, REVOCATION_REASON, (val: bigint) => typeof val === 'bigint');
    });

    it('should mark revoked certificate as not active', async () => {
      await registry.connect(issuer).revokeCertificate(CERT_ID, REVOCATION_REASON);
      expect(await registry.isCertificateActive(CERT_ID)).to.be.false;
      expect(await registry.verifyCertificate(CERT_ID, CERT_HASH_BYTES32)).to.be.false;
    });

    it('should not allow double-revocation', async () => {
      await registry.connect(issuer).revokeCertificate(CERT_ID, REVOCATION_REASON);
      await expect(
        registry.connect(issuer).revokeCertificate(CERT_ID, REVOCATION_REASON),
      ).to.be.reverted;
    });

    it('should not allow unauthorized user to revoke', async () => {
      await expect(
        registry.connect(unauthorized).revokeCertificate(CERT_ID, REVOCATION_REASON),
      ).to.be.reverted;
    });

    it('should store revocation reason in certificate record', async () => {
      await registry.connect(issuer).revokeCertificate(CERT_ID, REVOCATION_REASON);
      const cert = await registry.getCertificate(CERT_ID);
      expect(cert.status).to.equal(1); // REVOKED = 1
      expect(cert.revocationReason).to.equal(REVOCATION_REASON);
    });
  });

  // ── Suspension ────────────────────────────────────────────────────
  describe('Institution Suspension', () => {
    beforeEach(async () => {
      await registry.registerInstitution(INSTITUTION_ID, INSTITUTION_NAME, issuer.address);
      await registry.approveInstitution(INSTITUTION_ID);
      await registry.authorizeIssuer(INSTITUTION_ID, issuer.address);
    });

    it('should not allow suspended institution issuer to issue certificates', async () => {
      await registry.suspendInstitution(INSTITUTION_ID);
      await expect(
        registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID),
      ).to.be.reverted;
    });

    it('should allow reactivated institution issuer to issue certificates again', async () => {
      await registry.suspendInstitution(INSTITUTION_ID);
      await expect(registry.reactivateInstitution(INSTITUTION_ID)).to.emit(
        registry,
        'InstitutionReactivated',
      );
      await expect(
        registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID),
      ).to.emit(registry, 'CertificateIssued');
    });

    it('should prevent issuer from issuing or revoking for another institution', async () => {
      const OTHER_INST_ID = 'inst-uuid-other-college';
      await registry.registerInstitution(OTHER_INST_ID, 'Other College', superAdmin.address);
      await registry.approveInstitution(OTHER_INST_ID);
      await registry.authorizeIssuer(OTHER_INST_ID, superAdmin.address);

      await expect(
        registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, OTHER_INST_ID),
      ).to.be.reverted;

      await registry.connect(issuer).issueCertificate(CERT_ID, CERT_HASH_BYTES32, INSTITUTION_ID);
      await expect(
        registry.connect(superAdmin).revokeCertificate(CERT_ID, 'Unauthorized cross-inst revoke'),
      ).to.be.reverted;
    });
  });
});

