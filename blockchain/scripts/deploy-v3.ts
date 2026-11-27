import { ethers, network } from 'hardhat';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Deploy CertiChainRegistryV3 to local Hardhat or Ethereum Sepolia.
 * Mainnet (chainId 1) is explicitly blocked unless ALLOW_MAINNET_DEPLOY=true.
 */
async function main() {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);

  if (chainId === 1 && process.env.ALLOW_MAINNET_DEPLOY !== 'true') {
    throw new Error(
      'Mainnet deployment is disabled by default. Set ALLOW_MAINNET_DEPLOY=true only after a professional audit.',
    );
  }

  if (network.name === 'sepolia' && chainId !== 11155111) {
    throw new Error(`Expected Sepolia chainId 11155111, got ${chainId}`);
  }

  const [deployer] = await ethers.getSigners();
  console.log(`Deploying CertiChainRegistryV3 on ${network.name} (chainId=${chainId})...`);
  console.log(`Deployer: ${deployer.address}`);

  const Factory = await ethers.getContractFactory('CertiChainRegistryV3');
  const contract = await Factory.deploy(deployer.address);
  const deployTx = contract.deploymentTransaction();
  const receipt = await deployTx?.wait(1);
  await contract.waitForDeployment();
  const address = await contract.getAddress();

  const artifactPath = path.join(
    __dirname,
    '../artifacts/contracts/CertiChainRegistryV3.sol/CertiChainRegistryV3.json',
  );
  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
    const outPath = path.join(
      __dirname,
      '../../apps/backend/src/blockchain/abi/CertiChainRegistryV3.json',
    );
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          address,
          network: network.name,
          chainId,
          deployedAt: new Date().toISOString(),
          abi: artifact.abi,
        },
        null,
        2,
      ),
    );
  }

  console.log(`CertiChainRegistryV3 deployed at: ${address}`);
  console.log(`Deployment txHash: ${deployTx?.hash ?? 'unknown'}`);
  console.log(`Deployment blockNumber: ${receipt?.blockNumber ?? 'unknown'}`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

