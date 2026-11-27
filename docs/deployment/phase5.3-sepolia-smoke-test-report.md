# CertiChain V3 — Phase 5.3: Sepolia Smoke Test Report

**Network:** Ethereum Sepolia Testnet (`chainId: 11155111`)  
**V3 Contract:** `CertiChainRegistryV3` at `0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`  
**V2 Contract (Unchanged):** `CertiChainRegistry` at `0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`  
**Deployer / Admin:** `0x651025A34194D2C90bA9331a7a4B8Fc74954032f`

---

## 15-Point Verification Summary

| # | Test / Check | Result | Transaction Hash / Evidence | Notes |
|---|---|---|---|---|
| 1 | Contract deployment transaction receipt | **PASS** | `0x226e65851cc721c4d26e04f667e4afa8facbc29cb30e727bffd5439b7957c7f8` | `status: 1` |
| 2 | Contract address and deployment block | **PASS** | `0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5` | Block `12223915` |
| 3 | Sepolia chain ID | **PASS** | `11155111` | Verified via `ethers.provider.getNetwork()` |
| 4 | Contract bytecode verification | **PASS** | `11,711` bytes on-chain | Verified via `eth_getCode`; Etherscan source verification skipped (`ETHERSCAN_API_KEY` not set) |
| 5 | Initial admin and platform roles | **PASS** | `DEFAULT_ADMIN_ROLE=true`, `PLATFORM_ADMIN_ROLE=true`, `PAUSER_ROLE=true` | Granted to `0x651025A34194D2C90bA9331a7a4B8Fc74954032f` |
| 6 | Institution registration and approval | **PASS** | Reg: `0x302f3b562aba530abe268f09e170dd9fe7b2e82f478977578d760290b953ec19`<br>Approve: `0xa875fb5cf9c0178d6f2e34dfe3799c99826628e31bc434bf3841527c89672f48` | Both mined & confirmed |
| 7 | Issuer authorization | **PASS** | `0xd323543e690be83e3c458c930cda673681becb9e2467004174e4949099b3bf51` | `isAuthorizedIssuer(0x3619dc120705E9d5516E9e527dF38a16958e63B1) === true` |
| 8 | Credential issuance and on-chain registration | **PASS** | `0x263553ac99fee38e0f5c5b3c73188f8dde66b9db8d3a5e08d1e7fd12f75a632f` | Anchored on-chain |
| 9 | Credential verification | **PASS** | `verifyCredential()` -> `valid=true, status=1 (ACTIVE)` | Read-only verification |
| 10 | Suspension and reinstatement | **PASS** | Suspend: `0x7e691c1c58d2301ab56a333af169e11c94fe55995f6caf8cc64595965960d580`<br>Reinstate: `0xe0fabd7fb0058f14ee084005581649e6aec16f7be4e54ab8481595955f7c0df3` | `valid=false (status=2)` when suspended, `valid=true` after reinstate |
| 11 | Credential revocation | **PASS** | `0xbec6a604fb1bbcef1df2792e0ed1ddf02aefb400c9afccccce69139d0d4848c2` | `verifyCredential()` -> `valid=false, status=3 (REVOKED)` |
| 12 | Merkle batch root registration | **PASS** | `0x751d9d80138cf5430a0cab2563f6cf75982cd723604cb0fa388eea1ae24bec6f` | Domain-separated `CERTICHAIN_V3_MERKLE_LEAF` root |
| 13 | Merkle proof verification | **PASS** | `verifyBatchProof()` -> `true` | Verified on-chain |
| 14 | Unauthorized transaction rejection | **PASS** | `unauthorizedRejected: true` | Random wallet `pause.staticCall()` reverted |
| 15 | Existing V2 contract compatibility | **PASS** | `0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f` (`8,096` bytes) | `v2DeployerAuthorized: true`; V2 contract completely unchanged |
| Extra | Pause & Unpause | **PASS** | Pause: `0x8e2371863b6c897a31900064cc0e3ae829edab20a2ade8745b1d9d3274cc16e3`<br>Unpause: `0x7f57218292ca43c23d51fcd453f0f6af0d02d4638e02c6bc33cf230c88579a73` | Contract restored to unpaused (`paused() === false`) |

---

## Etherscan Links
- V3 Contract: https://sepolia.etherscan.io/address/0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5
- V3 Deploy Tx: https://sepolia.etherscan.io/tx/0x226e65851cc721c4d26e04f667e4afa8facbc29cb30e727bffd5439b7957c7f8
- V2 Contract (Unchanged): https://sepolia.etherscan.io/address/0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f

