import { ConfigService } from '@nestjs/config';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { BlockchainV3Service } from './blockchain-v3.service';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

describe('Sepolia Live Read Integration (CertiChainRegistryV3)', () => {
  const rpcUrl = process.env.SEPOLIA_RPC_URL || process.env.BLOCKCHAIN_RPC_URL;
  const privateKey = process.env.BLOCKCHAIN_SIGNER_PRIVATE_KEY || process.env.ISSUER_PRIVATE_KEY;
  const isSepoliaEnv =
    Boolean(rpcUrl && rpcUrl.includes('sepolia')) &&
    Boolean(privateKey) &&
    Number(process.env.CHAIN_ID || 11155111) === 11155111;

  const itSepolia = isSepoliaEnv ? it : it.skip;

  itSepolia('reads deployed V3 contract state and deployment receipt on Sepolia', async () => {
    const config = new ConfigService({
      BLOCKCHAIN_RPC_URL: rpcUrl,
      BLOCKCHAIN_NETWORK: 'sepolia',
      CHAIN_ID: 11155111,
      ISSUER_PRIVATE_KEY: privateKey,
      CONTRACT_ADDRESS: '0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f',
      CONTRACT_V3_ADDRESS: '0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5',
      TX_CONFIRMATIONS: 1,
      ALLOW_MAINNET: false,
    });

    const service = new BlockchainV3Service(config);
    expect(service.isV3Configured()).toBe(true);

    const status = await service.getNetworkStatus();
    expect(status.configuredChainId).toBe(11155111);
    expect(status.rpcReachable).toBe(true);
    expect(status.v2ContractAddress).toBe('0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f');
    expect(status.v3ContractAddress).toBe('0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5');

    const deployTx = await service.getTransactionDetails(
      '0x226e65851cc721c4d26e04f667e4afa8facbc29cb30e727bffd5439b7957c7f8',
    );
    expect(deployTx.found).toBe(true);
    expect(deployTx.confirmed).toBe(true);
    expect(deployTx.blockNumber).toBe(12223915);

    const missing = await service.getCredentialSafe('NON-EXISTENT-CERT-ID');
    expect(missing).toBeNull();
  }, 20000);
});

