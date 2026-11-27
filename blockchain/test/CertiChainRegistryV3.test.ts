import { expect } from 'chai';
import { ethers } from 'hardhat';
import { time } from '@nomicfoundation/hardhat-network-helpers';

function computeDomainLeaf(
  institutionId: string,
  batchId: string,
  credentialId: string,
  credentialHash: string,
): string {
  const domain = ethers.keccak256(ethers.toUtf8Bytes('CERTICHAIN_V3_MERKLE_LEAF'));
  const inner = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['bytes32', 'bytes32', 'bytes32', 'bytes32', 'bytes32'],
      [domain, institutionId, batchId, credentialId, credentialHash],
    ),
  );
  return ethers.keccak256(inner);
}

function buildSortedMerkleTree(leaves: string[]) {
  const level0 = [...leaves].sort();
  if (level0.length === 1) {
    return { root: level0[0], getProof: () => [] as string[] };
  }
  const levels: string[][] = [level0];
  let current = level0;
  while (current.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      if (i + 1 < current.length) {
        const [a, b] = current[i] <= current[i + 1] ? [current[i], current[i + 1]] : [current[i + 1], current[i]];
        next.push(ethers.keccak256(ethers.concat([a, b])));
      } else {
        next.push(current[i]);
      }
    }
    levels.push(next);
    current = next;
  }
  const getProof = (leaf: string): string[] => {
    let idx = levels[0].indexOf(leaf);
    if (idx === -1) return [];
    const proof: string[] = [];
    for (let lvl = 0; lvl < levels.length - 1; lvl++) {
      const pairIdx = idx % 2 === 0 ? idx + 1 : idx - 1;
      if (pairIdx < levels[lvl].length) {
        proof.push(levels[lvl][pairIdx]);
      }
      idx = Math.floor(idx / 2);
    }
    return proof;
  };
  return { root: current[0], getProof };
}

describe('CertiChainRegistryV3', function () {
  async function deployFixture() {
    const [platformAdmin, inst1Admin, inst2Admin, issuer1, issuer2, stranger] =
      await ethers.getSigners();
    const Factory = await ethers.getContractFactory('CertiChainRegistryV3');
    const registry = (await Factory.deploy(platformAdmin.address)) as any;
    await registry.waitForDeployment();

    const inst1Id = ethers.keccak256(ethers.toUtf8Bytes('inst-uuid-1'));
    const inst2Id = ethers.keccak256(ethers.toUtf8Bytes('inst-uuid-2'));
    const cred1Id = ethers.keccak256(ethers.toUtf8Bytes('CERT-V3-001'));
    const cred2Id = ethers.keccak256(ethers.toUtf8Bytes('CERT-V3-002'));
    const credHash1 = ethers.keccak256(ethers.toUtf8Bytes('pdf-bytes-1'));
    const credHash2 = ethers.keccak256(ethers.toUtf8Bytes('pdf-bytes-2'));
    const metaHash = ethers.keccak256(ethers.toUtf8Bytes('meta-1'));

    return {
      registry,
      platformAdmin,
      inst1Admin,
      inst2Admin,
      issuer1,
      issuer2,
      stranger,
      inst1Id,
      inst2Id,
      cred1Id,
      cred2Id,
      credHash1,
      credHash2,
      metaHash,
    };
  }

  describe('Institution Management', function () {
    it('registers, approves, prevents duplicates, suspends, and reactivates institutions', async function () {
      const { registry, inst1Admin, stranger, inst1Id } = await deployFixture();

      await expect(registry.registerInstitution(inst1Id, inst1Admin.address)).to.emit(
        registry,
        'InstitutionRegistered',
      );
      await expect(
        registry.registerInstitution(inst1Id, stranger.address),
      ).to.be.revertedWithCustomError(registry, 'InstitutionAlreadyExists');

      await expect(registry.approveInstitution(inst1Id)).to.emit(registry, 'InstitutionApproved');
      expect(await registry.isInstitutionAuthorized(inst1Id)).to.equal(true);

      await expect(registry.suspendInstitution(inst1Id)).to.emit(registry, 'InstitutionSuspended');
      expect(await registry.isInstitutionAuthorized(inst1Id)).to.equal(false);

      await expect(registry.reactivateInstitution(inst1Id)).to.emit(
        registry,
        'InstitutionReactivated',
      );
      expect(await registry.isInstitutionAuthorized(inst1Id)).to.equal(true);
    });

    it('rejects unauthorized institution management', async function () {
      const { registry, inst1Admin, stranger, inst1Id } = await deployFixture();
      await expect(
        registry.connect(stranger).registerInstitution(inst1Id, inst1Admin.address),
      ).to.be.reverted;
    });
  });

  describe('Issuer Authorization & Cross-Institution Isolation', function () {
    it('allows institution admin to authorize, suspend, reactivate, and revoke issuers', async function () {
      const { registry, inst1Admin, inst2Admin, issuer1, stranger, inst1Id, inst2Id } =
        await deployFixture();

      await registry.registerInstitution(inst1Id, inst1Admin.address);
      await registry.approveInstitution(inst1Id);
      await registry.registerInstitution(inst2Id, inst2Admin.address);
      await registry.approveInstitution(inst2Id);

      // Stranger cannot authorize
      await expect(
        registry.connect(stranger).authorizeIssuer(inst1Id, issuer1.address),
      ).to.be.revertedWithCustomError(registry, 'UnauthorizedInstitutionManager');

      // Inst2 admin cannot authorize for Inst1
      await expect(
        registry.connect(inst2Admin).authorizeIssuer(inst1Id, issuer1.address),
      ).to.be.revertedWithCustomError(registry, 'UnauthorizedInstitutionManager');

      // Inst1 admin authorizes issuer1
      await expect(registry.connect(inst1Admin).authorizeIssuer(inst1Id, issuer1.address)).to.emit(
        registry,
        'IssuerAuthorized',
      );
      expect(await registry.isAuthorizedIssuer(issuer1.address)).to.equal(true);

      // Suspend & reactivate
      await expect(registry.connect(inst1Admin).suspendIssuer(inst1Id, issuer1.address)).to.emit(
        registry,
        'IssuerSuspended',
      );
      expect(await registry.isAuthorizedIssuer(issuer1.address)).to.equal(false);

      await expect(registry.connect(inst1Admin).reactivateIssuer(inst1Id, issuer1.address)).to.emit(
        registry,
        'IssuerReactivated',
      );
      expect(await registry.isAuthorizedIssuer(issuer1.address)).to.equal(true);

      // Permanent revocation
      await expect(registry.connect(inst1Admin).revokeIssuer(inst1Id, issuer1.address)).to.emit(
        registry,
        'IssuerRevoked',
      );
      expect(await registry.isAuthorizedIssuer(issuer1.address)).to.equal(false);

      await expect(
        registry.connect(inst1Admin).reactivateIssuer(inst1Id, issuer1.address),
      ).to.be.revertedWithCustomError(registry, 'IssuerRevokedPermanently');
    });
  });

  describe('Credential Lifecycle & Expiry', function () {
    it('issues, verifies, suspends, reinstates, supersedes, and revokes credentials', async function () {
      const {
        registry,
        inst1Admin,
        inst2Admin,
        issuer1,
        issuer2,
        inst1Id,
        inst2Id,
        cred1Id,
        cred2Id,
        credHash1,
        credHash2,
        metaHash,
      } = await deployFixture();

      await registry.registerInstitution(inst1Id, inst1Admin.address);
      await registry.approveInstitution(inst1Id);
      await registry.connect(inst1Admin).authorizeIssuer(inst1Id, issuer1.address);

      await registry.registerInstitution(inst2Id, inst2Admin.address);
      await registry.approveInstitution(inst2Id);
      await registry.connect(inst2Admin).authorizeIssuer(inst2Id, issuer2.address);

      // Cross-institution issuance rejected
      await expect(
        registry.connect(issuer2).issueCredential(cred1Id, credHash1, inst1Id, 0, metaHash),
      ).to.be.revertedWithCustomError(registry, 'IssuerNotAuthorizedForInstitution');

      // Valid issuance
      await expect(
        registry.connect(issuer1).issueCredential(cred1Id, credHash1, inst1Id, 0, metaHash),
      ).to.emit(registry, 'CredentialIssued');

      // Duplicate credential rejected
      await expect(
        registry.connect(issuer1).issueCredential(cred1Id, credHash1, inst1Id, 0, metaHash),
      ).to.be.revertedWithCustomError(registry, 'CredentialAlreadyExists');

      let [valid, status] = await registry.verifyCredential(cred1Id, credHash1);
      expect(valid).to.equal(true);
      expect(status).to.equal(1); // ACTIVE

      // Suspend & Reinstate
      const reasonHash = ethers.keccak256(ethers.toUtf8Bytes('Audit'));
      await expect(
        registry.connect(inst1Admin).suspendCredential(cred1Id, reasonHash),
      ).to.emit(registry, 'CredentialSuspended');
      [valid, status] = await registry.verifyCredential(cred1Id, credHash1);
      expect(valid).to.equal(false);
      expect(status).to.equal(2); // SUSPENDED

      await expect(registry.connect(inst1Admin).reinstateCredential(cred1Id)).to.emit(
        registry,
        'CredentialReinstated',
      );
      [valid, status] = await registry.verifyCredential(cred1Id, credHash1);
      expect(valid).to.equal(true);

      // Supersede cred1Id -> cred2Id
      await expect(
        registry.connect(inst1Admin).supersedeCredential(cred1Id, cred2Id, credHash2, 0, metaHash),
      ).to.emit(registry, 'CredentialSuperseded');
      [valid, status] = await registry.verifyCredential(cred1Id, credHash1);
      expect(valid).to.equal(false);
      expect(status).to.equal(5); // SUPERSEDED

      // Revoke cred2Id permanently and reject reinstatement
      await expect(registry.connect(issuer1).revokeCredential(cred2Id, reasonHash)).to.emit(
        registry,
        'CredentialRevoked',
      );
      await expect(
        registry.connect(inst1Admin).reinstateCredential(cred2Id),
      ).to.be.revertedWithCustomError(registry, 'InvalidStatusTransition');
    });

    it('fails verification when credential expires', async function () {
      const { registry, inst1Admin, issuer1, inst1Id, cred1Id, credHash1, metaHash } =
        await deployFixture();
      await registry.registerInstitution(inst1Id, inst1Admin.address);
      await registry.approveInstitution(inst1Id);
      await registry.connect(inst1Admin).authorizeIssuer(inst1Id, issuer1.address);

      const now = await time.latest();
      const expiresAt = now + 3600;
      await registry.connect(issuer1).issueCredential(cred1Id, credHash1, inst1Id, expiresAt, metaHash);

      let [valid] = await registry.verifyCredential(cred1Id, credHash1);
      expect(valid).to.equal(true);

      await time.increase(4000);
      let effectiveStatus;
      [valid, effectiveStatus] = await registry.verifyCredential(cred1Id, credHash1);
      expect(valid).to.equal(false);
      expect(effectiveStatus).to.equal(4); // EXPIRED
    });
  });

  describe('Merkle Batch Anchoring & Pause', function () {
    it('registers batch root, verifies valid proofs, rejects invalid/cross-institution proofs, and respects pause', async function () {
      const {
        registry,
        inst1Admin,
        inst2Admin,
        issuer1,
        stranger,
        inst1Id,
        inst2Id,
        cred1Id,
        cred2Id,
        credHash1,
        credHash2,
      } = await deployFixture();

      await registry.registerInstitution(inst1Id, inst1Admin.address);
      await registry.approveInstitution(inst1Id);
      await registry.connect(inst1Admin).authorizeIssuer(inst1Id, issuer1.address);
      await registry.registerInstitution(inst2Id, inst2Admin.address);
      await registry.approveInstitution(inst2Id);

      const batchId = ethers.keccak256(ethers.toUtf8Bytes('BATCH-2026-001'));
      const leaf1 = computeDomainLeaf(inst1Id, batchId, cred1Id, credHash1);
      const leaf2 = computeDomainLeaf(inst1Id, batchId, cred2Id, credHash2);
      const tree = buildSortedMerkleTree([leaf1, leaf2]);

      await expect(
        registry.connect(issuer1).registerBatchRoot(batchId, inst1Id, tree.root),
      ).to.emit(registry, 'BatchRootRegistered');

      // Duplicate batch rejected
      await expect(
        registry.connect(issuer1).registerBatchRoot(batchId, inst1Id, tree.root),
      ).to.be.revertedWithCustomError(registry, 'BatchAlreadyExists');

      const proof1 = tree.getProof(leaf1);
      expect(await registry.verifyBatchProof(batchId, inst1Id, cred1Id, credHash1, proof1)).to.equal(
        true,
      );

      // Invalid hash or cross-institution fails
      expect(await registry.verifyBatchProof(batchId, inst1Id, cred1Id, credHash2, proof1)).to.equal(
        false,
      );
      expect(await registry.verifyBatchProof(batchId, inst2Id, cred1Id, credHash1, proof1)).to.equal(
        false,
      );

      // Pause blocks state changes
      await expect(registry.connect(stranger).pause()).to.be.reverted;
      await expect(registry.pause()).to.emit(registry, 'ContractPaused');
      await expect(registry.connect(inst1Admin).authorizeIssuer(inst1Id, stranger.address)).to.be
        .reverted;
      await expect(registry.unpause()).to.emit(registry, 'ContractUnpaused');
    });
  });
});
