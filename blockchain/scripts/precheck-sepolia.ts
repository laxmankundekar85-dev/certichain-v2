import { ethers, network } from 'hardhat';

async function main() {
  const net = await ethers.provider.getNetwork();
  const [deployer] = await ethers.getSigners();
  const balance = await ethers.provider.getBalance(deployer.address);

  console.log(
    JSON.stringify(
      {
        networkName: network.name,
        chainId: Number(net.chainId),
        deployerAddress: deployer.address,
        balanceEth: ethers.formatEther(balance),
        hasRpcUrl: Boolean(process.env.BLOCKCHAIN_RPC_URL),
        hasPrivateKey: Boolean(process.env.ISSUER_PRIVATE_KEY),
        hasEtherscanKey: Boolean(process.env.ETHERSCAN_API_KEY),
        v2ContractAddress: process.env.CONTRACT_ADDRESS || null,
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

