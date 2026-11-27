# CertiChain V3 — Phase 5.1: Security, Standards Compliance & Full Integration Audit

**Audit Date:** 2026-11-27  
**Scope:** CertiChain V2 + V3 Phases 1–5 (Smart Contracts, Backend API, Database, Cryptography, Frontend, Observability, Dependencies)  
**Deployment Guardrail:** No deployments or remote Git pushes were executed during this audit.

---

## 1. Overall Project Audit

CertiChain V3 preserves all V2 academic certificate issuance, PDFKit/SHA-256 hashing, QR verification, and Sepolia contract compatibility (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`) while adding V3 credential types, versioned templates, Zod-backed schemas, authorized issuers, bulk CSV/XLSX issuance, `CertiChainRegistryV3.sol` with Merkle batch anchoring, W3C Verifiable Credentials, SD-JWT selective disclosure, an Employer Portal, and Prometheus telemetry.

### Summary of Findings by Severity
- **Critical:** 0
- **High:** 2 (1 fixed locally in VC canonicalization/key-separation; 1 architectural/operational — transitive npm advisories requiring major framework upgrades)
- **Medium:** 3 (all 3 fixed locally: SD-JWT duplicate disclosure protection, Prometheus route cardinality, `/api/metrics` optional bearer protection)
- **Low:** 2 (1 fixed locally: duplicate pending consent prevention; 1 open: `VC_ED25519_PRIVATE_KEY` KMS/secret provisioning in production)
- **Informational:** 2 (Slither not installed on Windows host; `prom-client` v15 deprecation notice in favor of `@prometheus-io/client`)

---

## 2. W3C Verifiable Credentials Audit (`VerifiableCredentialsService`)

- **[HIGH — FIXED] Proof Suite & Canonicalization Alignment:**
  - *Previous state:* `issueW3cCredential()` labeled the proof `Ed25519Signature2020` while using sorted-key JSON (`sortKeysDeep`) instead of URDNA2015/RDFC-1.0.
  - *Fix applied:* Switched to W3C Data Integrity `DataIntegrityProof` with `cryptosuite: "eddsa-jcs-2022"` and context `https://w3id.org/security/data-integrity/v2`, hashing `SHA-256(canonicalProofConfig) || SHA-256(canonicalDocument)` before Ed25519 signing and verification.
- **[LOW — OPEN] Full External JSON-LD Context Resolution:**
  - Verification currently validates the Ed25519 `eddsa-jcs-2022` signature, expiration, and live PostgreSQL revocation/suspension/expiry state without fetching remote `@context` documents at runtime (preventing SSRF and offline failures). External JSON-LD processors expecting RDFC-1.0 must use an `eddsa-jcs-2022`-compatible verifier.

---

## 3. SD-JWT Selective Disclosure Audit

- **Serialization & Hashing:** Each claim is salted with 128-bit `randomBytes(16)` and encoded as `base64url(JSON.stringify([salt, key, value]))`, with SHA-256 digests (`_sd_alg: "sha-256"`) signed inside an EdDSA (`alg: "EdDSA"`, `typ: "vc+sd-jwt"`) JWT.
- **[MEDIUM — FIXED] Duplicate Disclosure & Prototype-Pollution Guard:**
  - `verifySdJwtPresentation()` now tracks `seenDigests` to reject duplicated disclosures (`Duplicate disclosure detected`) and rejects `__proto__`, `constructor`, and `prototype` claim keys.
- **[INFORMATIONAL] Key Binding JWT (`kb-jwt`):** Holder key-binding (`cnf` + `kb-jwt`) is not yet enforced on presentations; presentations rely on time-bounded, revocable `CredentialShareToken` links and live registry status checks.

---

## 4. Cryptographic Key-Management Findings

- **[HIGH — FIXED] Key Separation from `JWT_ACCESS_SECRET`:**
  - *Previous state:* `VerifiableCredentialsService` derived the Ed25519 key directly from `JWT_ACCESS_SECRET`, meaning rotating `JWT_ACCESS_SECRET` would invalidate all previously issued W3C VCs and SD-JWTs.
  - *Fix applied:* Added dedicated `VC_ED25519_PRIVATE_KEY` configuration in `app.config.ts` and `VerifiableCredentialsService` (with a domain-separated `vc-signing:` dev fallback only when `VC_ED25519_PRIVATE_KEY` is unset).
- **Public Key Publishing:** `GET /api/v3/vc/did-document` exports only the public `OKP` Ed25519 JWK (`d` private parameter is never included), verified by unit and E2E tests.
- **Recommended Production Key Architecture:** Provision a dedicated Ed25519 keypair in Render/cloud secret manager (`VC_ED25519_PRIVATE_KEY`) and rotate via versioned `kid` entries in the DID document.

---

## 5. Student Consent & Employer Security Findings

- **Tenant & Ownership Isolation:** Verified that students can only share/export their own credentials and respond to their own `EmployerVerificationRequest` records; cross-student access throws `ForbiddenException`.
- **[LOW — FIXED] Duplicate Pending Consent Prevention:** `EmployerPortalService.requestConsent()` now rejects duplicate `PENDING` requests for the same `(employerUserId, certificateId)`.
- **Token Security:** `CredentialShareToken` stores only `SHA-256(rawToken)` (`tokenHash`), enforces `expiresAt`, and immediately blocks access when `revokedAt` is set.

---

## 6. Database & API Audit

- **Migrations:** All 6 additive Prisma migrations (`init`, `phase1_reliability`, `phase2_credential_engine`, `phase3_issuers_and_batches`, `phase4_blockchain_v3`, `phase5_vc_consent_analytics`) are applied cleanly (`Database schema is up to date!`).
- **Validation & Guards:** Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), `JwtAuthGuard`, `RolesGuard`, `ThrottlerGuard` (100 req / 60s), `Helmet`, and `requestIdMiddleware` are active across all V2 and V3 routes.
- **Observability Fixes:**
  - **[MEDIUM — FIXED]** `MetricsInterceptor` now uses `req.route?.path ?? 'unmatched'` (eliminating dynamic-ID high cardinality in Prometheus labels) and records `certichain_http_errors_total` for `>= 400` responses.
  - **[MEDIUM — FIXED]** `GET /api/metrics` supports optional `METRICS_BEARER_TOKEN` authentication when configured.

---

## 7. Dependency Vulnerability Report (`npm audit --omit=dev`)

**Summary:** `0 critical`, `12 high`, `11 moderate`, `0 low` (23 total transitive advisories).

| Package | Vulnerable Range | Reachability in CertiChain | Fix Available | Breaking? |
|---|---|---|---|---|
| `@nestjs/config` | `1.1.6 - 4.0.3` | Transitive `lodash` | `12.1.1` | Yes (SemVer major) |
| `@nestjs/platform-express` | `<=11.1.14` | HTTP body parsing / `multer` | `12.6.3` | Yes (SemVer major) |
| `@nestjs/swagger` | `<=11.2.6` | Dev-only OpenAPI UI (`NODE_ENV !== 'production'`) | `12.1.3` | Yes (SemVer major) |
| `body-parser` | `<=1.20.8` | Express JSON parsing (mitigated by DTO validation) | via `@nestjs/platform-express@12` | Yes |
| `js-yaml` | `4.0.0 - 4.3.1` | Only via `@nestjs/swagger` (disabled in prod) | via `@nestjs/swagger@12` | Yes |
| `lodash` | `4.0.0 - 4.17.23` | Transitive in NestJS packages (`_.template` not called) | via `@nestjs/swagger@12` | Yes |
| `multer` | `<=2.4.0` | Multipart uploads (mitigated by size/MIME/ext checks) | `2.5.0` | Yes (SemVer major) |
| `zod` | `<4.6.6` | Schema validation (mitigated by bounded field counts) | `4.6.7` | Yes (SemVer major) |
| `prisma` / `@prisma/config` / `deepmerge-ts` / `effect` | `prisma 6.13+` / `<8.0.0` / `<=3.22.0` | CLI / migration tooling only, not runtime API | Prisma major | Yes |

*Decision:* Blind force-upgrading to NestJS 12 / Zod 4 / Prisma 7 would introduce breaking framework changes; these remain documented and mitigated by input/file-size limits and disabling Swagger in production.

---

## 8. Integration Test Results

Executed in [phase5-workflows.e2e-spec.ts](file:///r:/certichain/apps/backend/test/phase5-workflows.e2e-spec.ts), [app.e2e-spec.ts](file:///r:/certichain/apps/backend/test/app.e2e-spec.ts), and unit/Hardhat suites:
- **W3C VC Export & Verification (Workflow B):** Verified `DataIntegrityProof` (`eddsa-jcs-2022`), public DID JWK exposure, and tampered payload rejection.
- **SD-JWT Selective Disclosure & Employer Consent (Workflows C, D, E):** Verified consent request, student approval minting SD-JWT, hidden fields (`grade` omitted), duplicate disclosure rejection, and revoked share token returning `400`.
- **Lifecycle & V2 Compatibility (Workflows F, G, H):** Verified `SUSPENDED`, `REINSTATED`, `EXPIRED`, `REVOKED`, and V2 contract verification routing.

---

## 9. Issues Fixed in Phase 5.1
1. Upgraded W3C VC proof suite to `DataIntegrityProof` (`eddsa-jcs-2022`) matching canonical JCS hashing.
2. Added dedicated `VC_ED25519_PRIVATE_KEY` config separating VC signing keys from `JWT_ACCESS_SECRET`.
3. Added duplicate-disclosure and prototype-pollution guards in `VerifiableCredentialsService.verifySdJwtPresentation()`.
4. Fixed Prometheus high-cardinality route labels (`req.route?.path ?? 'unmatched'`), added `certichain_http_errors_total`, and added optional `METRICS_BEARER_TOKEN` guard on `/api/metrics`.
5. Added duplicate pending consent prevention in `EmployerPortalService.requestConsent()`.
6. Added negative security unit tests and `phase5-workflows.e2e-spec.ts`.

---

## 10. Issues Still Unresolved
- Transitive `npm audit` advisories tied to NestJS 10 / Zod 3 / Prisma 6 major versions (scheduled for a dedicated major-version upgrade window).
- Optional holder key-binding (`kb-jwt`) for SD-JWT presentations.

---

## 11. Remaining Deployment Blockers
1. Provision a dedicated `VC_ED25519_PRIVATE_KEY` and `METRICS_BEARER_TOKEN` in production environment variables.
2. Configure `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` for live email delivery.
3. Obtain explicit user approval before deploying `CertiChainRegistryV3.sol` to Sepolia and setting `CONTRACT_V3_ADDRESS`.

---

## 12. Exact Commands & Verified Test Results
- `npx prisma validate` (`apps/backend`): **Passed**
- `npx prisma migrate status` (`apps/backend`): **6 migrations found, Database schema is up to date!**
- `npx turbo run build --ui=stream`: **Passed (3/3 tasks)**
- `npx turbo run lint --ui=stream`: **Passed (4/4 tasks)**
- `npx jest --no-cache --maxWorkers=2` (`apps/backend`): **19 suites passed, 50 tests passed (0 failed, 0 skipped)**
- `npm run test:e2e -- --no-cache` (`apps/backend`): **2 suites passed, 7 tests passed (0 failed, 0 skipped)**
- `npx hardhat test` (`blockchain/`): **34 passing (28 V2 + 6 V3, 0 failed, 0 skipped)**

---

## Deployment-Readiness Assessment
**Status: READY FOR STAGING / SEPOLIA V3 DEPLOYMENT (WITH EXPLICIT APPROVAL)** once `VC_ED25519_PRIVATE_KEY` and `SMTP_*` environment variables are provisioned in the target environment.

