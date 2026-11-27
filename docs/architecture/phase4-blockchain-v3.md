# CertiChain V3 — Phase 4: Blockchain Infrastructure & Smart Contract Upgrade

## 1. Dual-Contract Compatibility Architecture

```mermaid
flowchart LR
    Verifier["Public Verifier / API"] --> Compat["BlockchainCompatibilityService"]
    Compat -->|"contractVersion == V2"| V2["CertiChainRegistry.sol (Sepolia V2)"]
    Compat -->|"contractVersion == V3"| V3["CertiChainRegistryV3.sol (V3)"]
    Compat -->|"Batch Proof"| Merkle["BatchMerkleAnchor & BatchMerkleProof"]
    V3 -->|"Logs & Reorg Recovery"| Indexer["BlockchainIndexerService"]
    Indexer -->|"Idempotent [txHash, logIndex]"| DB[("PostgreSQL")]
```

## 2. On-Chain Credential Lifecycle (`CertiChainRegistryV3.sol`)

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: issueCredential()
    ACTIVE --> SUSPENDED: suspendCredential()
    SUSPENDED --> ACTIVE: reinstateCredential()
    ACTIVE --> EXPIRED: block.timestamp > expiresAt
    ACTIVE --> SUPERSEDED: supersedeCredential()
    SUSPENDED --> SUPERSEDED: supersedeCredential()
    EXPIRED --> SUPERSEDED: supersedeCredential()
    ACTIVE --> REVOKED: revokeCredential()
    SUSPENDED --> REVOKED: revokeCredential()
    EXPIRED --> REVOKED: revokeCredential()
    REVOKED --> [*]
    SUPERSEDED --> [*]
```

## 3. Domain-Separated Merkle Batch Anchoring
- **Leaf Formula:** `keccak256(bytes.concat(keccak256(abi.encode(MERKLE_LEAF_DOMAIN, institutionId, batchId, credentialId, credentialHash))))`.
- **Security:** Double-hashing prevents second-preimage attacks; `MERKLE_LEAF_DOMAIN` + `institutionId` + `batchId` prevent cross-institution and cross-batch proof replay.
- **Individual Lifecycle Check:** `verifyBatchProof()` checks whether an individual credential record exists in `_credentials`; if revoked, suspended, superseded, or expired, proof verification returns `false`.

## 4. Deployment & Safety Checklist
1. `CertiChainRegistry.sol` (V2 at `0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`) remains untouched.
2. `deploy-v3.ts` blocks Ethereum Mainnet (`chainId == 1`) unless `ALLOW_MAINNET_DEPLOY=true`.
3. Sepolia deployment requires explicit user approval before running `npx hardhat run scripts/deploy-v3.ts --network sepolia`.

