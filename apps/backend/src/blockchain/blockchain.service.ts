import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers, Contract, JsonRpcProvider, NonceManager, Wallet } from 'ethers';
import * as fs from 'fs';
import * as path from 'path';
import { sha256HexToBytes32 } from '../common/utils/sha256.util';

export interface OnChainCertificate {
  institutionId: string;
  certHash: string;
  issuedBy: string;
  issuedAt: number;
  status: number; // 0 = ACTIVE, 1 = REVOKED
  revocationReason: string;
}

export interface BlockchainTxReceipt {
  txHash: string;
  blockNumber: number;
  gasUsed: string;
  contractAddress: string;
  network: string;
}

@Injectable()
export class BlockchainService {
  private readonly logger = new Logger(BlockchainService.name);
  private readonly provider: JsonRpcProvider;
  private readonly wallet: Wallet;
  private readonly signer: NonceManager;
  private readonly contractAddress: string;
  private readonly networkName: string;
  private readonly confirmations: number;
  private readonly abi: ethers.InterfaceAbi;

  constructor(private readonly config: ConfigService) {
    const rpcUrl = this.config.get<string>('BLOCKCHAIN_RPC_URL', 'http://127.0.0.1:8545');
    const privateKey = this.config.get<string>('ISSUER_PRIVATE_KEY', '').trim();
    this.contractAddress = this.config.get<string>(
      'CONTRACT_ADDRESS',
      '0x0000000000000000000000000000000000000000',
    );
    this.networkName = this.config.get<string>('BLOCKCHAIN_NETWORK', 'hardhat-local');
    this.confirmations = this.config.get<number>('TX_CONFIRMATIONS', 1);

    this.provider = new JsonRpcProvider(rpcUrl, undefined, { cacheTimeout: -1 });
    this.wallet = new Wallet(privateKey, this.provider);
    this.signer = new NonceManager(this.wallet);
    this.abi = this.loadAbi();
  }

  private loadAbi(): ethers.InterfaceAbi {
    const candidates = [
      path.resolve(__dirname, 'abi/CertiChainRegistry.json'),
      path.resolve(process.cwd(), 'src/blockchain/abi/CertiChainRegistry.json'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as {
          abi: ethers.InterfaceAbi;
        };
        return parsed.abi;
      }
    }
    throw new Error('CertiChainRegistry ABI JSON not found');
  }

  isConfigured(): boolean {
    return (
      Boolean(this.contractAddress) &&
      this.contractAddress !== '0x0000000000000000000000000000000000000000'
    );
  }

  getSignerAddress(): string {
    return this.wallet.address;
  }

  getContractAddress(): string {
    return this.contractAddress;
  }

  getNetworkName(): string {
    return this.networkName;
  }

  private getWriteContract(): Contract {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Smart contract address is not configured. Deploy CertiChainRegistry and set CONTRACT_ADDRESS.',
      );
    }
    return new Contract(this.contractAddress, this.abi, this.signer);
  }

  private getReadContract(): Contract {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Smart contract address is not configured on the backend.',
      );
    }
    return new Contract(this.contractAddress, this.abi, this.provider);
  }

  private isNetworkError(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    const msg = error.message.toLowerCase();
    return (
      msg.includes('econnrefused') ||
      msg.includes('network') ||
      msg.includes('timeout') ||
      msg.includes('could not detect network') ||
      msg.includes('failed to fetch') ||
      msg.includes('server_error')
    );
  }

  async ensureInstitutionAuthorized(
    institutionId: string,
    name: string,
    walletAddress?: string | null,
  ): Promise<string | null> {
    if (!this.isConfigured()) {
      this.logger.warn('Contract not configured; skipping on-chain institution authorization');
      return null;
    }

    const contract = this.getWriteContract();
    const targetWallet = walletAddress || this.wallet.address;

    try {
      let currentStatus: number | null = null;
      try {
        currentStatus = Number(await contract.getInstitutionStatus(institutionId));
      } catch {
        currentStatus = null;
      }

      const targetAuthorized = await this.isAuthorizedIssuer(targetWallet);
      const backendAuthorized = await this.isAuthorizedIssuer(this.wallet.address);

      if (currentStatus === 1 && targetAuthorized && backendAuthorized) {
        return null;
      }

      if (currentStatus === null) {
        const regTx = await contract.registerInstitution(institutionId, name, targetWallet);
        await regTx.wait(this.confirmations);
      }

      if (currentStatus !== 1) {
        const appTx = await contract.approveInstitution(institutionId);
        await appTx.wait(this.confirmations);
      }

      let lastHash: string | null = null;
      if (!targetAuthorized) {
        const authTx = await contract.authorizeIssuer(institutionId, targetWallet);
        const receipt = await authTx.wait(this.confirmations);
        lastHash = receipt?.hash ?? authTx.hash;
      }

      if (targetWallet.toLowerCase() !== this.wallet.address.toLowerCase() && !backendAuthorized) {
        const backendAuthTx = await contract.authorizeIssuer(institutionId, this.wallet.address);
        const receipt = await backendAuthTx.wait(this.confirmations);
        lastHash = receipt?.hash ?? backendAuthTx.hash;
      }

      return lastHash;
    } catch (error) {
      this.signer.reset();
      this.logger.error(
        `On-chain institution authorization failed for ${institutionId}`,
        error instanceof Error ? error.stack : error,
      );
      throw new ServiceUnavailableException(
        'Blockchain transaction failed while authorizing institution',
      );
    }
  }

  async suspendInstitution(institutionId: string): Promise<string | null> {
    if (!this.isConfigured()) return null;
    try {
      const contract = this.getWriteContract();
      const tx = await contract.suspendInstitution(institutionId);
      const receipt = await tx.wait(this.confirmations);
      return receipt?.hash ?? tx.hash;
    } catch (error) {
      this.logger.warn(`On-chain suspend skipped/failed: ${String(error)}`);
      return null;
    }
  }

  async reactivateInstitution(institutionId: string): Promise<string | null> {
    if (!this.isConfigured()) return null;
    try {
      const contract = this.getWriteContract();
      const tx = await contract.reactivateInstitution(institutionId);
      const receipt = await tx.wait(this.confirmations);
      return receipt?.hash ?? tx.hash;
    } catch (error) {
      this.logger.warn(`On-chain reactivate skipped/failed: ${String(error)}`);
      return null;
    }
  }

  async issueCertificate(
    certId: string,
    sha256Hex: string,
    institutionId: string,
    onSubmitted?: (txHash: string) => Promise<void>,
  ): Promise<BlockchainTxReceipt> {
    const contract = this.getWriteContract();
    const bytes32Hash = sha256HexToBytes32(sha256Hex);

    const tx = await contract.issueCertificate(certId, bytes32Hash, institutionId);
    if (onSubmitted) {
      await onSubmitted(tx.hash);
    }

    const receipt = await tx.wait(this.confirmations);
    if (!receipt || receipt.status !== 1) {
      throw new Error('Smart contract transaction reverted');
    }

    return {
      txHash: receipt.hash,
      blockNumber: Number(receipt.blockNumber),
      gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : '0',
      contractAddress: this.contractAddress,
      network: this.networkName,
    };
  }

  async revokeCertificate(certId: string, reason: string): Promise<BlockchainTxReceipt> {
    const contract = this.getWriteContract();
    const tx = await contract.revokeCertificate(certId, reason);
    const receipt = await tx.wait(this.confirmations);
    if (!receipt || receipt.status !== 1) {
      throw new Error('Smart contract revocation reverted');
    }
    return {
      txHash: receipt.hash,
      blockNumber: Number(receipt.blockNumber),
      gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : '0',
      contractAddress: this.contractAddress,
      network: this.networkName,
    };
  }

  async getCertificate(certId: string): Promise<OnChainCertificate | null> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException('Blockchain contract not configured');
    }

    const contract = this.getReadContract();
    try {
      const result = await contract.getCertificate(certId);
      return {
        institutionId: result[0] as string,
        certHash: result[1] as string,
        issuedBy: result[2] as string,
        issuedAt: Number(result[3]),
        status: Number(result[4]),
        revocationReason: result[5] as string,
      };
    } catch (error) {
      if (this.isNetworkError(error)) {
        throw new ServiceUnavailableException('Blockchain RPC is currently unreachable');
      }
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('CertificateNotFound')) {
        return null;
      }
      // If revert reason is decoded or generic CALL_EXCEPTION on missing cert
      if (msg.includes('CALL_EXCEPTION')) {
        return null;
      }
      throw new ServiceUnavailableException('Unable to query blockchain certificate state');
    }
  }

  async isAuthorizedIssuer(walletAddress: string): Promise<boolean> {
    if (!this.isConfigured()) return false;
    try {
      const contract = this.getReadContract();
      return Boolean(await contract.isAuthorizedIssuer(walletAddress));
    } catch (error) {
      if (this.isNetworkError(error)) {
        throw new ServiceUnavailableException('Blockchain RPC is currently unreachable');
      }
      return false;
    }
  }

  async getTransactionReceipt(txHash: string) {
    try {
      return await this.provider.getTransactionReceipt(txHash);
    } catch (error) {
      if (this.isNetworkError(error)) {
        throw new ServiceUnavailableException('Blockchain RPC is currently unreachable');
      }
      return null;
    }
  }
}

