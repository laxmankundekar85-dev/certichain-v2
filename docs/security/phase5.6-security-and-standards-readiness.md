# CertiChain V3 — Phase 5.6: Dependency Security Remediation & Final Standards Compliance

**Date:** 2026-11-27  
**Deployment Guardrail:** Completed locally only; no staging/production deployments, no contract redeployments, and no GitHub pushes were executed.

---

## 1. Dependency Vulnerability Table (`npm audit --omit=dev`)

**Summary:** `0 critical`, `12 high`, `11 moderate`, `0 low` (23 total).

| Package | Installed | Severity | Vulnerable Path | Fixed Version | Affects CertiChain? | Recommended Remediation |
|---|---|---|---|---|---|---|
| `@nestjs/config` | `3.3.0` | High | `backend -> @nestjs/config -> lodash` | `12.1.1` (Major) | No (`_.template` unused) | Schedule NestJS 12 migration window |
| `@nestjs/platform-express` | `10.4.22` | High | `backend -> @nestjs/platform-express -> body-parser/multer` | `12.6.3` (Major) | Partially mitigated | Reverse proxy body limits + upload bounds; NestJS 12 upgrade |
| `@nestjs/swagger` | `8.1.1` | High | `backend -> @nestjs/swagger -> js-yaml/lodash` | `12.1.3` (Major) | No in prod (`NODE_ENV !== 'production'`) | Disabled in production; upgrade with NestJS 12 |
| `body-parser` | `1.20.4` | High | `@nestjs/platform-express -> body-parser` | via `@nestjs/platform-express@12` | Mitigated by DTO limits | Upgrade with NestJS 12 |
| `js-yaml` | `4.1.0` | High | `@nestjs/swagger -> js-yaml` | via `@nestjs/swagger@12` | No in prod | Disabled in production |
| `lodash` | `4.17.21` | High | `@nestjs/config`, `bull`, `recharts` | via `@nestjs/swagger@12` | No (`_.template`/`_.omit` unused) | Upgrade with NestJS 12 |
| `multer` | `1.4.5-lts.2`, `2.0.2` | High | `backend`, `@nestjs/platform-express` | `2.5.0` (Major) | Mitigated by 2MB/5MB size, MIME & extension checks | Upgrade to `multer@2.5.0` during NestJS 11/12 upgrade |
| `zod` | `3.25.76` | High | `backend`, `frontend` | `4.6.7` (Major) | Mitigated by bounded schema sizes | Plan Zod 3 → 4 migration carefully |
| `prisma` / `@prisma/config` / `deepmerge-ts` / `effect` | `6.19.3` | High | `@prisma/client -> prisma -> @prisma/config` | Prisma 7+ (Major) | No (CLI/migration tooling only, not HTTP runtime) | Plan Prisma 6 → 7 migration carefully |
| `@nestjs/core`, `@nestjs/common`, `@nestjs/bull`, `@nestjs/bull-shared`, `bull`, `exceljs`, `file-type`, `qs`, `uuid`, `react-router`, `react-router-dom` | Various | Moderate | NestJS 10 / Bull 4 / ExcelJS / React Router 7 | SemVer Major / Transitive | Low/Mitigated (`exceljs` sanitized; SPA client routing only) | Track for next major dependency maintenance cycle |

---

## 2. Fixes Completed in Phase 5.6
- **SD-JWT Optional Holder Binding (`kb+jwt`):**
  - Updated [vc.dto.ts](file:///r:/certichain/apps/backend/src/verifiable-credentials/dto/vc.dto.ts), [verifiable-credentials.service.ts](file:///r:/certichain/apps/backend/src/verifiable-credentials/verifiable-credentials.service.ts), and [verifiable-credentials.controller.ts](file:///r:/certichain/apps/backend/src/verifiable-credentials/verifiable-credentials.controller.ts).
  - Supports optional `holderPublicKeyJwk` (`cnf.jwk`) on SD-JWT issuance and validates trailing `kb+jwt` (`typ: "kb+jwt"`, `alg: "EdDSA"`, `sd_hash`, `nonce`, `aud`, 5-minute `iat` window, and replay protection via `usedKbJwtHashes`) without breaking existing share links.
- **Interoperability Tests ([interoperability.spec.ts](file:///r:/certichain/apps/backend/src/verifiable-credentials/interoperability.spec.ts)):**
  - Added positive and negative tests for `kb+jwt` holder binding, replay rejection, and wrong-nonce rejection.

---

## 3. Remaining Vulnerabilities
- 12 High and 11 Moderate transitive advisories remain in `package-lock.json` because all fixes require breaking SemVer-major framework upgrades (NestJS 10 → 12, Prisma 6 → 7, Zod 3 → 4).

---

## 4. VC Standards Findings
- Implements W3C Data Integrity `DataIntegrityProof` (`cryptosuite: "eddsa-jcs-2022"`) with `https://w3id.org/security/data-integrity/v2`, `@context` in `proofConfig`, `SHA-256(JCS(proofConfig)) || SHA-256(JCS(document))`, and multibase `base58btc` (`z`) `proofValue`.
- **Honest Scope Statement:** Independently tested against Node.js `crypto` + DID Document `publicKeyJwk` + independent JCS/`base58btc` functions; not yet run against an external third-party W3C VC test-suite harness.

---

## 5. SD-JWT & Holder-Binding Findings
- Implements IETF SD-JWT (`vc+sd-jwt`, `alg: "EdDSA"`, `_sd_alg: "sha-256"`, 128-bit salts, duplicate-disclosure rejection, prototype-pollution key filtering, expiration, and revocation).
- **Holder-Binding Status:** Implemented as optional `cnf.jwk` + `kb+jwt` verification with `sd_hash`, `nonce`, `aud`, `iat` freshness, and replay cache while preserving backward compatibility for existing `/share/:token` links.

---

## 6. Smart Contract Verification Status
- **Deployed V3 (`0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`, Sepolia Block `12223915`):** `11,711` bytes verified on-chain via `eth_getCode`; all 15/15 Sepolia smoke tests passed.
- **Etherscan Source Verification:** Pending `ETHERSCAN_API_KEY` in `.env`. Once configured, run:
  ```bash
  cd blockchain
  npx hardhat verify --network sepolia 0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5 0x651025A34194D2C90bA9331a7a4B8Fc74954032f
  ```
- **V2 (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`):** Unchanged (`8,096` bytes).

---

## 7. Environment Security Findings
- `.gitignore` excludes `.env`, `.env.*.local`, `*.pem`, `*.key`.
- `app.config.ts` enforces `NODE_ENV=production` fail-fast validation for `VC_ED25519_PRIVATE_KEY`, `METRICS_BEARER_TOKEN` (>= 16 chars), and non-zero `CONTRACT_ADDRESS`.
- `AuthController` sets `httpOnly: true`, `secure: isProd`, `sameSite: isProd ? 'none' : 'lax'` on refresh cookies.

---

## 8. Verified Test Results
- `npx prisma validate` & `npx prisma migrate status`: **Passed** (6 migrations, up to date)
- `npx turbo run build --ui=stream`: **Passed (3/3 tasks)**
- `npx turbo run lint --ui=stream`: **Passed (4/4 tasks)**
- `npx jest --no-cache --maxWorkers=2`: **23 suites passed, 59 tests passed** (0 failed, 0 skipped)
- `npm run test:e2e -- --no-cache`: **2 suites passed, 7 tests passed** (0 failed, 0 skipped)
- `npx hardhat test`: **34 passing** (28 V2 + 6 V3)

---

## 9. Remaining Risks & Staging Readiness Recommendation
- **Remaining Risks:** Major-version transitive npm advisories (NestJS 12 / Prisma 7 / Zod 4) and in-memory `usedKbJwtHashes` replay cache (recommend Redis-backed `SET NX EX` in multi-instance production).
- **Staging Readiness Recommendation:** **READY FOR STAGING DEPLOYMENT** (with `CONTRACT_V3_ADDRESS=0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`, `VC_ED25519_PRIVATE_KEY`, `METRICS_BEARER_TOKEN`, and `SMTP_*` configured).

