import { HardhatUserConfig } from 'hardhat/config';
import '@nomicfoundation/hardhat-toolbox';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables from root .env
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const SEPOLIA_RPC_URL = process.env.BLOCKCHAIN_RPC_URL || '';
// Never hardcode a real private key. Use only test wallets.
const DEPLOYER_PRIVATE_KEY =
  process.env.ISSUER_PRIVATE_KEY ||
  // Hardhat account #0 — only for local development, never production
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

const config: HardhatUserConfig = {
  solidity: {
    version: '0.8.24',
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
      viaIR: false,
    },
  },

  networks: {
    // Local Hardhat node — fastest for development
    localhost: {
      url: 'http://127.0.0.1:8545',
      chainId: 31337,
    },

    // Hardhat in-process network — used for `npx hardhat test`
    hardhat: {
      chainId: 31337,
      mining: {
        auto: true,       // Auto-mine every transaction (instant blocks)
        interval: 0,
      },
    },

    // Ethereum Sepolia testnet — for staging/demo
    sepolia: {
      url: SEPOLIA_RPC_URL,
      chainId: 11155111,
      accounts: [DEPLOYER_PRIVATE_KEY],
      gasPrice: 'auto',
    },
  },

  paths: {
    sources: './contracts',
    tests: './test',
    cache: './cache',
    artifacts: './artifacts',
  },

  // Export ABI to backend directory after compile
  typechain: {
    outDir: '../apps/backend/src/blockchain/typechain',
    target: 'ethers-v6',
  },

  // Etherscan verification (for Sepolia)
  etherscan: {
    apiKey: {
      sepolia: process.env.ETHERSCAN_API_KEY || '',
    },
  },

  // Gas reporter (optional, enable when benchmarking)
  gasReporter: {
    enabled: process.env.REPORT_GAS === 'true',
    currency: 'USD',
  },
};

export default config;

