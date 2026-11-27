import { ethers } from 'hardhat';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Deploy CertiChainRegistry to Ethereum Sepolia testnet.
 *
 * Before running:
 * 1. Get test ETH from https://sepoliafaucet.com/
 * 2. Set in .env:
 *    BLOCKCHAIN_RPC_URL=https://sepolia.infura.io/v3/YOUR_PROJECT_ID
 *    ISSUER_PRIVATE_KEY=0x<your-test-wallet-key>
 *
 * Run:
 *   npx hardhat run scripts/deploy-sepolia.ts --network sepolia
 *
 * Then update CONTRACT_ADDRESS in your .env with the printed address.
 */
async function main() {
  console.log('🚀 Deploying CertiChainRegistry to Sepolia testnet...\n');

  const [deployer] = await ethers.getSigners();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log(`📋 Deployer address: ${deployer.address}`);
  console.log(`💰 Balance: ${ethers.formatEther(balance)} ETH`);

  if (balance < ethers.parseEther('0.01')) {
    console.warn('⚠️  Low balance! Get test ETH from https://sepoliafaucet.com/');
  }

  const CertiChainRegistry = await ethers.getContractFactory('CertiChainRegistry');
  console.log('\n📝 Estimating gas...');

  const registry = await CertiChainRegistry.deploy(deployer.address);
  console.log(`📡 Transaction submitted: ${registry.deploymentTransaction()?.hash}`);
  console.log('⏳ Waiting for confirmation (this may take 15-30 seconds)...');

  await registry.waitForDeployment();
  const contractAddress = await registry.getAddress();

  console.log(`\n✅ CertiChainRegistry deployed!`);
  console.log(`   Address:  ${contractAddress}`);
  console.log(`   Network:  Sepolia`);
  console.log(`   Explorer: https://sepolia.etherscan.io/address/${contractAddress}`);

  // Save ABI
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
    console.log(`📄 ABI saved to backend.`);
  }

  console.log(`\n📝 Add to your .env:`);
  console.log(`   CONTRACT_ADDRESS=${contractAddress}`);
  console.log(`   BLOCKCHAIN_NETWORK=sepolia`);
  console.log(`   CHAIN_ID=11155111`);
  console.log(`   ETHERSCAN_BASE_URL=https://sepolia.etherscan.io`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});

