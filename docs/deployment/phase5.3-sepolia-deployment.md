# CertiChain V3 — Phase 5.3: Sepolia Testnet Deployment Record

- **Contract:** `CertiChainRegistryV3`
- **Address:** `0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`
- **Transaction Hash:** `0x226e65851cc721c4d26e04f667e4afa8facbc29cb30e727bffd5439b7957c7f8`
- **Deployment Block:** `12223915`
- **Network / Chain ID:** Ethereum Sepolia (`11155111`)
- **Initial Roles (`0x651025A34194D2C90bA9331a7a4B8Fc74954032f`):** `DEFAULT_ADMIN_ROLE`, `PLATFORM_ADMIN_ROLE`, `PAUSER_ROLE`
- **Bytecode Verification:** Verified `11,711` bytes deployed via `eth_getCode`; automated Etherscan source verification skipped because `ETHERSCAN_API_KEY` is not configured.
- **V2 Compatibility:** Existing V2 contract at `0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f` (`8,096` bytes) remains completely untouched.

## Backend Configuration (Local / Staging Only — Not Applied to Live Prod)
```env
CONTRACT_ADDRESS=0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f
CONTRACT_V3_ADDRESS=0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5
BLOCKCHAIN_NETWORK=sepolia
CHAIN_ID=11155111
```

## Smoke Test Results
See [phase5.3-sepolia-smoke-test-report.md](file:///r:/certichain/docs/deployment/phase5.3-sepolia-smoke-test-report.md) for all 15/15 PASS results and Sepolia transaction hashes.

