import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Contract,
  ethers,
  JsonRpcProvider,
  keccak256,
  NonceManager,
  toUtf8Bytes,
  Wallet,
} from 'ethers';
import * as fs from 'fs';
import * as path from 'path';
import { sha256HexToBytes32 } from '../common/utils/sha256.util';

@Injectable()
export class BlockchainV3Service {
  private readonly logger = new Logger(BlockchainV3Service.name);
  private readonly provider: JsonRpcProvider;
  private readonly wallet: Wallet;
  private readonly signer: NonceManager;
  private readonly contractV3Address: string;
  private readonly contractV2Address: string;
  private readonly networkName: string;
  private readonly chainId: number;
  private readonly confirmations: number;
  private readonly allowMainnet: boolean;
  private readonly abi: ethers.InterfaceAbi;

  constructor(private readonly config: ConfigService) {
    const rpcUrl =
      this.config.get<string>('SEPOLIA_RPC_URL') ||
      this.config.get<string>('BLOCKCHAIN_RPC_URL', 'http://127.0.0.1:8545');
    const privateKey = (
      this.config.get<string>('BLOCKCHAIN_SIGNER_PRIVATE_KEY') ||
      this.config.get<string>('ISSUER_PRIVATE_KEY', '')
    ).trim();
    this.contractV2Address =
      this.config.get<string>('CONTRACT_V2_ADDRESS') ||
      this.config.get<string>('CONTRACT_ADDRESS', '0x0000000000000000000000000000000000000000');
    this.contractV3Address = this.config.get<string>(
      'CONTRACT_V3_ADDRESS',
      '0x0000000000000000000000000000000000000000',
    );
    this.networkName = this.config.get<string>('BLOCKCHAIN_NETWORK', 'hardhat-local');
    this.chainId = Number(this.config.get<number>('CHAIN_ID', 31337));
    this.confirmations = Number(this.config.get<number>('TX_CONFIRMATIONS', 1));
    this.allowMainnet = Boolean(this.config.get<boolean>('ALLOW_MAINNET', false));

    this.provider = new JsonRpcProvider(rpcUrl, undefined, { cacheTimeout: -1 });
    this.wallet = new Wallet(privateKey, this.provider);
    this.signer = new NonceManager(this.wallet);
    this.abi = this.loadV3Abi();
  }

  private loadV3Abi(): ethers.InterfaceAbi {
    const candidates = [
      path.resolve(__dirname, '../blockchain/abi/CertiChainRegistryV3.json'),
      path.resolve(process.cwd(), 'src/blockchain/abi/CertiChainRegistryV3.json'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as {
          abi: ethers.InterfaceAbi;
        };
        return parsed.abi;
      }
    }
    this.logger.warn('CertiChainRegistryV3.json ABI not found; V3 contract calls disabled');
    return [];
  }

  isV3Configured(): boolean {
    return (
      this.abi !== undefined &&
      Array.isArray(this.abi) &&
      this.abi.length > 0 &&
      Boolean(this.contractV3Address) &&
      this.contractV3Address !== '0x0000000000000000000000000000000000000000'
    );
  }

  toBytes32Id(raw: string): string {
    if (/^0x[a-fA-F0-9]{64}$/.test(raw)) return raw;
    return keccak256(toUtf8Bytes(raw));
  }

  getV3Address(): string {
    return this.contractV3Address;
  }

  getNetworkName(): string {
    return this.networkName;
  }

  getSignerAddress(): string {
    return this.wallet.address;
  }

  getV3Abi(): ethers.InterfaceAbi {
    return this.abi;
  }

  getProvider(): JsonRpcProvider {
    return this.provider;
  }

  async validateChainId(): Promise<{ chainId: number; blockNumber: number; reachable: boolean }> {
    if (this.chainId === 1 && !this.allowMainnet) {
      throw new BadRequestException('Ethereum Mainnet is disabled by configuration');
    }
    try {
      const [net, blockNumber] = await Promise.all([
        this.provider.getNetwork(),
        this.provider.getBlockNumber(),
      ]);
      const actualChainId = Number(net.chainId);
      if (actualChainId !== this.chainId) {
        throw new BadRequestException(
          `Chain ID mismatch: expected ${this.chainId}, RPC returned ${actualChainId}`,
        );
      }
      return { chainId: actualChainId, blockNumber, reachable: true };
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      return { chainId: this.chainId, blockNumber: 0, reachable: false };
    }
  }

  async getNetworkStatus() {
    const rpc = await this.validateChainId();
    return {
      network: this.networkName,
      configuredChainId: this.chainId,
      mainnetEnabled: this.allowMainnet,
      rpcReachable: rpc.reachable,
      latestBlock: rpc.blockNumber,
      signerAddress: this.wallet.address,
      v2ContractAddress: this.contractV2Address,
      v3ContractAddress: this.contractV3Address,
      v3Configured: this.isV3Configured(),
    };
  }

  private getReadContract(): Contract {
    if (!this.isV3Configured()) {
      throw new ServiceUnavailableException('CertiChainRegistryV3 is not configured/deployed');
    }
    return new Contract(this.contractV3Address, this.abi, this.provider);
  }

  private getWriteContract(): Contract {
    if (!this.isV3Configured()) {
      throw new ServiceUnavailableException('CertiChainRegistryV3 is not configured/deployed');
    }
    if (this.chainId === 1 && !this.allowMainnet) {
      throw new BadRequestException('Mainnet writes are disabled by safety policy');
    }
    return new Contract(this.contractV3Address, this.abi, this.signer);
  }

  async getInstitution(institutionId: string) {
    const contract = this.getReadContract();
    const key = this.toBytes32Id(institutionId);
    const inst = await contract.getInstitution(key);
    return {
      institutionId: inst.institutionId,
      adminWallet: inst.adminWallet,
      status: Number(inst.status),
      authorizedIssuerCount: Number(inst.authorizedIssuerCount),
      registeredAt: Number(inst.registeredAt),
      approvedAt: Number(inst.approvedAt),
    };
  }

  async approveInstitution(institutionId: string, adminWallet?: string | null) {
    const contract = this.getWriteContract();
    const key = this.toBytes32Id(institutionId);
    let exists = true;
    try {
      await contract.getInstitution(key);
    } catch {
      exists = false;
    }
    if (!exists) {
      const regTx = await contract.registerInstitution(key, adminWallet || this.wallet.address);
      await regTx.wait(this.confirmations);
    }
    const tx = await contract.approveInstitution(key);
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async suspendInstitution(institutionId: string) {
    const contract = this.getWriteContract();
    const tx = await contract.suspendInstitution(this.toBytes32Id(institutionId));
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async reactivateInstitution(institutionId: string) {
    const contract = this.getWriteContract();
    const tx = await contract.reactivateInstitution(this.toBytes32Id(institutionId));
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async authorizeIssuer(institutionId: string, walletAddress: string) {
    const contract = this.getWriteContract();
    const tx = await contract.authorizeIssuer(this.toBytes32Id(institutionId), walletAddress);
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async suspendIssuer(institutionId: string, walletAddress: string) {
    const contract = this.getWriteContract();
    const tx = await contract.suspendIssuer(this.toBytes32Id(institutionId), walletAddress);
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async reactivateIssuer(institutionId: string, walletAddress: string) {
    const contract = this.getWriteContract();
    const tx = await contract.reactivateIssuer(this.toBytes32Id(institutionId), walletAddress);
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async revokeIssuer(institutionId: string, walletAddress: string) {
    const contract = this.getWriteContract();
    const tx = await contract.revokeIssuer(this.toBytes32Id(institutionId), walletAddress);
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async getCredentialSafe(credentialId: string) {
    try {
      return await this.getCredential(credentialId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('CredentialNotFound') || msg.includes('CALL_EXCEPTION')) {
        return null;
      }
      throw err;
    }
  }

  async issueCredential(
    credentialId: string,
    sha256Hex: string,
    institutionId: string,
    expiresAtUnix = 0,
    metadataHash?: string,
    onSubmitted?: (txHash: string) => Promise<void>,
  ) {
    const contract = this.getWriteContract();
    const tx = await contract.issueCredential(
      this.toBytes32Id(credentialId),
      sha256HexToBytes32(sha256Hex),
      this.toBytes32Id(institutionId),
      expiresAtUnix,
      metadataHash ?? this.toBytes32Id(credentialId),
    );
    if (onSubmitted) {
      await onSubmitted(tx.hash);
    }
    const receipt = await tx.wait(this.confirmations);
    if (!receipt || receipt.status !== 1) {
      throw new Error('V3 issueCredential transaction reverted');
    }
    return {
      txHash: receipt.hash,
      blockNumber: Number(receipt.blockNumber),
      gasUsed: receipt.gasUsed ? receipt.gasUsed.toString() : '0',
      contractAddress: this.contractV3Address,
      network: this.networkName,
    };
  }

  async supersedeCredential(
    oldCredentialId: string,
    newCredentialId: string,
    newSha256Hex: string,
    newExpiresAtUnix = 0,
    newMetadataHash?: string,
    onSubmitted?: (txHash: string) => Promise<void>,
  ) {
    const contract = this.getWriteContract();
    const tx = await contract.supersedeCredential(
      this.toBytes32Id(oldCredentialId),
      this.toBytes32Id(newCredentialId),
      sha256HexToBytes32(newSha256Hex),
      newExpiresAtUnix,
      newMetadataHash ?? this.toBytes32Id(newCredentialId),
    );
    if (onSubmitted) {
      await onSubmitted(tx.hash);
    }
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async getCredential(credentialId: string) {
    const contract = this.getReadContract();
    const cred = await contract.getCredential(this.toBytes32Id(credentialId));
    return {
      credentialId: cred.credentialId,
      credentialHash: cred.credentialHash,
      institutionId: cred.institutionId,
      issuedBy: cred.issuedBy,
      issuedAt: Number(cred.issuedAt),
      expiresAt: Number(cred.expiresAt),
      status: Number(cred.status),
      replacementCredentialId: cred.replacementCredentialId,
      metadataHash: cred.metadataHash,
    };
  }

  async verifyCredential(credentialId: string, sha256Hex: string) {
    const contract = this.getReadContract();
    const [valid, status] = await contract.verifyCredential(
      this.toBytes32Id(credentialId),
      sha256HexToBytes32(sha256Hex),
    );
    return { valid: Boolean(valid), effectiveStatus: Number(status) };
  }

  async suspendCredential(credentialId: string, reason: string) {
    const contract = this.getWriteContract();
    const tx = await contract.suspendCredential(
      this.toBytes32Id(credentialId),
      keccak256(toUtf8Bytes(reason)),
    );
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async reinstateCredential(credentialId: string) {
    const contract = this.getWriteContract();
    const tx = await contract.reinstateCredential(this.toBytes32Id(credentialId));
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async revokeCredential(credentialId: string, reason: string) {
    const contract = this.getWriteContract();
    const tx = await contract.revokeCredential(
      this.toBytes32Id(credentialId),
      keccak256(toUtf8Bytes(reason)),
    );
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async registerBatchRoot(batchId: string, institutionId: string, merkleRoot: string) {
    const contract = this.getWriteContract();
    const tx = await contract.registerBatchRoot(
      this.toBytes32Id(batchId),
      this.toBytes32Id(institutionId),
      merkleRoot,
    );
    const receipt = await tx.wait(this.confirmations);
    return { txHash: receipt.hash, blockNumber: Number(receipt.blockNumber) };
  }

  async verifyBatchProofOnChain(
    batchId: string,
    institutionId: string,
    credentialId: string,
    credentialHash: string,
    proof: string[],
  ): Promise<boolean> {
    const contract = this.getReadContract();
    return Boolean(
      await contract.verifyBatchProof(
        this.toBytes32Id(batchId),
        this.toBytes32Id(institutionId),
        this.toBytes32Id(credentialId),
        sha256HexToBytes32(credentialHash),
        proof,
      ),
    );
  }

  async getTransactionDetails(txHash: string) {
    try {
      const [tx, receipt] = await Promise.all([
        this.provider.getTransaction(txHash),
        this.provider.getTransactionReceipt(txHash),
      ]);
      return {
        txHash,
        found: Boolean(tx),
        confirmed: Boolean(receipt && receipt.status === 1),
        blockNumber: receipt ? Number(receipt.blockNumber) : null,
        gasUsed: receipt?.gasUsed ? receipt.gasUsed.toString() : null,
        from: tx?.from ?? null,
        to: tx?.to ?? null,
      };
    } catch {
      throw new ServiceUnavailableException('Unable to query transaction from RPC');
    }
  }
}

