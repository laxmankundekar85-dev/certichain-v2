import { ethers } from 'hardhat';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Deploy CertiChainRegistry to the local Hardhat network.
 *
 * Usage:
 *   npx hardhat node              (in a separate terminal)
 *   npx hardhat run scripts/deploy.ts --network localhost
 *
 * After running, copy the contract address to your .env:
 *   CONTRACT_ADDRESS=0x...
 */
async function main() {
  console.log('🚀 Deploying CertiChainRegistry to local Hardhat network...\n');

  const [deployer] = await ethers.getSigners();
  console.log(`📋 Deployer address: ${deployer.address}`);
  console.log(`💰 Deployer balance: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`);

  // Deploy
  const CertiChainRegistry = await ethers.getContractFactory('CertiChainRegistry');
  const registry = await CertiChainRegistry.deploy(deployer.address);
  await registry.waitForDeployment();

  const contractAddress = await registry.getAddress();
  console.log(`✅ CertiChainRegistry deployed at: ${contractAddress}`);

  // Save ABI to backend
  const artifactPath = path.join(
    __dirname,
    '../artifacts/contracts/CertiChainRegistry.sol/CertiChainRegistry.json',
  );

  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
    const abiPath = path.join(
      __dirname,
      '../../apps/backend/src/blockchain/abi/CertiChainRegistry.json',
    );
    fs.writeFileSync(
      abiPath,
      JSON.stringify({ address: contractAddress, abi: artifact.abi }, null, 2),
    );
    console.log(`📄 ABI saved to: ${abiPath}`);
  }

  console.log('\n📝 Next steps:');
  console.log(`   1. Add to your .env file:`);
  console.log(`      CONTRACT_ADDRESS=${contractAddress}`);
  console.log(`   2. The deployer wallet (${deployer.address}) is the Super Admin`);
  console.log(`   3. Restart the backend to pick up the new contract address`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

