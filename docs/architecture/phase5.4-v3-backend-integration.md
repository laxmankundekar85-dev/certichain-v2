# CertiChain V3 — Phase 5.4: Complete V3 Blockchain Backend Integration

## 1. Deployed Contracts (Ethereum Sepolia, Chain ID `11155111`)
- **V3 Contract (`CertiChainRegistryV3`):** `0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5` (Deploy Tx: `0x226e65851cc721c4d26e04f667e4afa8facbc29cb30e727bffd5439b7957c7f8`, Block: `12223915`)
- **V2 Contract (`CertiChainRegistry`, Preserved):** `0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`

## 2. Configuration
`app.config.ts` and `BlockchainV3Service` support both standard and explicit Phase 5.4 environment variables:
- `SEPOLIA_RPC_URL` (falls back to `BLOCKCHAIN_RPC_URL`)
- `CONTRACT_V2_ADDRESS` (falls back to `CONTRACT_ADDRESS`)
- `CONTRACT_V3_ADDRESS`
- `BLOCKCHAIN_SIGNER_PRIVATE_KEY` (falls back to `ISSUER_PRIVATE_KEY`)
- `CHAIN_ID=11155111`, `ALLOW_MAINNET=false`

Secrets are validated server-side and never exposed to the React frontend.

## 3. Transaction Lifecycle & V2/V3 Routing
- **Lifecycle:** Every blockchain write creates/updates `CertificateTransaction` through `PENDING → SUBMITTED` (via `onSubmitted(txHash)`) `→ CONFIRMED | FAILED`.
- **Idempotency:** Before submitting `issueCredential` on V3, `CertificateIssuanceJobService` queries `BlockchainV3Service.getCredentialSafe(certificateId)` and reconciles DB state if already anchored on-chain.
- **V2/V3 Compatibility:** `certificates.contract_version` (`V2` default, `V3` for new V3 credentials when `CONTRACT_V3_ADDRESS` is configured) routes `VerificationService`, `CredentialLifecycleService`, and `BlockchainCompatibilityService` without migrating or breaking V2 records.

## 4. Event Indexing & Reconciliation
- `BlockchainIndexerService` polls `provider.getLogs`, parses events using `CertiChainRegistryV3.json`, deduplicates via `[txHash, logIndex]`, detects chain reorganizations against `lastBlockHash`, and reconciles `BatchMerkleAnchor` (`BatchRootRegistered`) and `Certificate` (`CredentialRevoked`) states in PostgreSQL.

## 5. Verification & Limitations
- Real Sepolia read integration tested in [sepolia-read.integration.spec.ts](file:///r:/certichain/apps/backend/src/blockchain-v3/sepolia-read.integration.spec.ts).
- **Limitation:** Because `CONTRACT_V3_ADDRESS` is only activated in target environments once configured, local `.env` / staging must explicitly set `CONTRACT_V3_ADDRESS=0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5` to route new V3 credentials to Sepolia V3.

