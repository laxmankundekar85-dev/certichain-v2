import { ethers } from 'hardhat';

const V3_ADDRESS = '0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5';
const V2_ADDRESS = '0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f';
const DEPLOY_TX_HASH = '0x226e65851cc721c4d26e04f667e4afa8facbc29cb30e727bffd5439b7957c7f8';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function sendAndWait(txPromise: Promise<any>, label: string): Promise<string> {
  const tx = await txPromise;
  await tx.wait(1);
  await sleep(3000);
  console.log(`OK ${label}: ${tx.hash}`);
  return tx.hash;
}

async function main() {
  const [deployer] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  const deployReceipt = await ethers.provider.getTransactionReceipt(DEPLOY_TX_HASH);
  const [v3Code, v2Code] = await Promise.all([
    ethers.provider.getCode(V3_ADDRESS),
    ethers.provider.getCode(V2_ADDRESS),
  ]);

  if (v3Code === '0x') throw new Error('V3 bytecode missing at deployed address');
  if (v2Code === '0x') throw new Error('V2 bytecode missing');

  const v3 = (await ethers.getContractAt('CertiChainRegistryV3', V3_ADDRESS)) as any;
  const v2 = (await ethers.getContractAt('CertiChainRegistry', V2_ADDRESS)) as any;
  const v2DeployerAuthorized = await v2.isAuthorizedIssuer(deployer.address);

  const defaultAdminRole = await v3.DEFAULT_ADMIN_ROLE();
  const platformAdminRole = await v3.PLATFORM_ADMIN_ROLE();
  const pauserRole = await v3.PAUSER_ROLE();

  const roles = {
    DEFAULT_ADMIN_ROLE: await v3.hasRole(defaultAdminRole, deployer.address),
    PLATFORM_ADMIN_ROLE: await v3.hasRole(platformAdminRole, deployer.address),
    PAUSER_ROLE: await v3.hasRole(pauserRole, deployer.address),
  };

  const tag = Date.now().toString();
  const instId = ethers.keccak256(ethers.toUtf8Bytes(`SMOKE-INST-${tag}`));
  const credId = ethers.keccak256(ethers.toUtf8Bytes(`SMOKE-CRED-${tag}`));
  const credHash = ethers.keccak256(ethers.toUtf8Bytes(`SMOKE-PDF-${tag}`));
  const metaHash = ethers.keccak256(ethers.toUtf8Bytes(`SMOKE-META-${tag}`));
  const reasonHash = ethers.keccak256(ethers.toUtf8Bytes('Sepolia smoke test'));
  const batchId = ethers.keccak256(ethers.toUtf8Bytes(`SMOKE-BATCH-${tag}`));

  const txs: Record<string, string> = {};

  // 1. Register Institution (use fresh random wallet as institution admin so repeated runs don't collide)
  const instAdminWallet = ethers.Wallet.createRandom().address;
  txs.registerInstitution = await sendAndWait(
    v3.registerInstitution(instId, instAdminWallet),
    'registerInstitution',
  );

  // 2. Approve Institution
  txs.approveInstitution = await sendAndWait(
    v3.approveInstitution(instId),
    'approveInstitution',
  );

  // 3. Authorize Issuer (fresh test issuer address)
  const testIssuerAddress = ethers.Wallet.createRandom().address;
  txs.authorizeIssuer = await sendAndWait(
    v3.authorizeIssuer(instId, testIssuerAddress),
    'authorizeIssuer',
  );
  const testIssuerAuthorized = await v3.isAuthorizedIssuer(testIssuerAddress);

  // 4. Issue Credential
  txs.issueCredential = await sendAndWait(
    v3.issueCredential(credId, credHash, instId, 0, metaHash),
    'issueCredential',
  );

  // 5. Verify Credential
  const [validActive, statusActive] = await v3.verifyCredential(credId, credHash);

  // 6. Suspend Credential
  txs.suspendCredential = await sendAndWait(
    v3.suspendCredential(credId, reasonHash),
    'suspendCredential',
  );
  const [validSuspended, statusSuspended] = await v3.verifyCredential(credId, credHash);

  // 7. Reinstate Credential
  txs.reinstateCredential = await sendAndWait(
    v3.reinstateCredential(credId),
    'reinstateCredential',
  );
  const [validReinstated] = await v3.verifyCredential(credId, credHash);

  // 8. Revoke Credential
  txs.revokeCredential = await sendAndWait(
    v3.revokeCredential(credId, reasonHash),
    'revokeCredential',
  );
  const [validRevoked, statusRevoked] = await v3.verifyCredential(credId, credHash);

  // 9. Register Merkle Batch Root (single leaf tree -> root = leaf)
  const domain = ethers.keccak256(ethers.toUtf8Bytes('CERTICHAIN_V3_MERKLE_LEAF'));
  const batchCredId = ethers.keccak256(ethers.toUtf8Bytes(`SMOKE-BATCH-CRED-${tag}`));
  const batchCredHash = ethers.keccak256(ethers.toUtf8Bytes(`SMOKE-BATCH-PDF-${tag}`));
  const leaf = ethers.keccak256(
    ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['bytes32', 'bytes32', 'bytes32', 'bytes32', 'bytes32'],
        [domain, instId, batchId, batchCredId, batchCredHash],
      ),
    ),
  );
  txs.registerBatchRoot = await sendAndWait(
    v3.registerBatchRoot(batchId, instId, leaf),
    'registerBatchRoot',
  );

  // 10. Verify Merkle Proof
  const merkleValid = await v3.verifyBatchProof(batchId, instId, batchCredId, batchCredHash, []);

  // 11. Unauthorized operation rejection (simulate from stranger via eth_call)
  const stranger = ethers.Wallet.createRandom(ethers.provider);
  let unauthorizedRejected = false;
  try {
    await v3.connect(stranger).pause.staticCall();
  } catch {
    unauthorizedRejected = true;
  }

  // 12. Pause & Unpause
  txs.pause = await sendAndWait(v3.pause(), 'pause');
  const pausedState = await v3.paused();

  txs.unpause = await sendAndWait(v3.unpause(), 'unpause');
  const unpausedState = await v3.paused();

  console.log(
    JSON.stringify(
      {
        chainId: Number(net.chainId),
        deployReceipt: {
          txHash: deployReceipt?.hash,
          blockNumber: deployReceipt?.blockNumber,
          status: deployReceipt?.status,
          contractAddress: deployReceipt?.contractAddress,
        },
        v3CodeBytes: (v3Code.length - 2) / 2,
        v2CodeBytes: (v2Code.length - 2) / 2,
        v2DeployerAuthorized,
        roles,
        checks: {
          testIssuerAddress,
          testIssuerAuthorized,
          validActive,
          statusActive: Number(statusActive),
          validSuspended,
          statusSuspended: Number(statusSuspended),
          validReinstated,
          validRevoked,
          statusRevoked: Number(statusRevoked),
          merkleValid,
          unauthorizedRejected,
          pausedState,
          unpausedState,
        },
        txs,
      },
      null,
      2,
    ),
  );
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

