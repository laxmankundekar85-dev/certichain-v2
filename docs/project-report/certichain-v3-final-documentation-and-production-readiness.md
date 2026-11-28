# CertiChain V3 — Final Architecture, Operations & Production Readiness Guide

## 1. Project Overview
**CertiChain** is a multi-institution academic credential management and verification platform combining PostgreSQL 16 + Prisma, NestJS 10, React 18 + Vite, W3C Verifiable Credentials (`eddsa-jcs-2022`), SD-JWT selective disclosure, and Ethereum Sepolia smart contracts (`CertiChainRegistry` V2 and `CertiChainRegistryV3`).

## 2. Problem Statement
Paper and unanchored digital academic certificates are vulnerable to forgery, manual verification delays, lack of selective privacy disclosure, and single-institution lock-in.

## 3. Objectives
- Provide tamper-evident cryptographic anchoring (SHA-256 PDF hash + Sepolia V2/V3 registry).
- Support multi-institution governance (Super Admin onboarding, Institution Admin, Authorized Issuers, Students, Employers).
- Enable privacy-preserving verification via QR codes, W3C Verifiable Credentials, SD-JWT, and consent-filtered portfolios.
- Enforce multi-level issuance approvals, audit trails, and rules-based anomaly detection.

## 4. Proposed Solution & 5. System Architecture
```mermaid
flowchart LR
  UI["React 18 + Vite SPA (Vercel)"] -->|HTTPS REST + JWT| API["NestJS 10 API (Render)"]
  API -->|Prisma ORM| DB["PostgreSQL 16 (Neon)"]
  API -->|BullMQ / Fallback| Q["Job Queue (Redis / In-Process)"]
  API -->|Ethers.js v6| RPC["Ethereum Sepolia RPC"]
  RPC --> V2["CertiChainRegistry V2"]
  RPC --> V3["CertiChainRegistryV3"]
  API -->|PDF/QR| ST["Storage (LOCAL / S3)"]
```

## 6. Technology Stack
- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS 3, TanStack Query v5, React Router v6, Recharts, Lucide React.
- **Backend**: NestJS 10, TypeScript, Passport JWT, Argon2id, PDFKit, QRCode, BullMQ/IORedis, Ethers.js v6, Zod, class-validator.
- **Database**: PostgreSQL 16 with Prisma 6 ORM (additive migrations).
- **Blockchain**: Solidity, Hardhat, Ethereum Sepolia (Chain ID `11155111`).

## 7. Database Architecture
Core models: `User`, `RefreshToken`, `Institution`, `InstitutionAdminMapping`, `InstitutionAdminInvitation`, `Student`, `Certificate`, `CertificateTransaction`, `VerificationLog`, `RevocationLog`, `AuditLog`.
V3 & Phase 6 models: `CredentialTypeDefinition`, `CredentialSchema`, `CredentialTemplate`, `CredentialStatusHistory`, `CredentialRelationship`, `Issuer`, `IssuerInvitation`, `CredentialBatch`, `BatchMerkleAnchor`, `CredentialShareToken`, `EmployerVerificationRequest`, `Department`, `AcademicProgram`, `AcademicYear`, `CredentialCorrectionRequest`, `StudentPortfolioShare`, `CertificateApprovalRequest`, `InstitutionApiKey`, `InstitutionWebhook`, `WebhookDeliveryLog`, `FraudAlert`, `Notification`.

## 8. Blockchain & 9. Smart Contract Architecture
- **V2 (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`)**: Legacy institution authorization, certificate issuance, verification, and revocation.
- **V3 (`0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`)**: Role-based access control (`DEFAULT_ADMIN_ROLE`, `PLATFORM_ADMIN_ROLE`, `INSTITUTION_ADMIN_ROLE`, `AUTHORIZED_ISSUER_ROLE`, `PAUSER_ROLE`), institution lifecycle (`registerInstitution`, `approveInstitution`, `suspendInstitution`, `reactivateInstitution`), credential lifecycle (`issueCredential`, `suspendCredential`, `reinstateCredential`, `supersedeCredential`, `revokeCredential`), expiry enforcement, and Merkle batch root anchoring.
- **Privacy**: No student PII is written on-chain; only `keccak256` identifiers and PDF SHA-256 hashes are stored.

## 10. API Documentation & 11. User Roles
- **Swagger/OpenAPI**: Enabled in non-production (`NODE_ENV !== 'production'`).
- **Roles**:
  - `SUPER_ADMIN`: Platform governance, Add Institution & approval, V3 on-chain sync, Blockchain Monitor, Reconciliation, Fraud Alerts, System Health, Audit Logs.
  - `INSTITUTION_ADMIN`: Students, Departments/Programs/Years, Approvals, Correction Reviews, Templates, Issuers, Credentials, Bulk Issuance, ERP API Keys & Webhooks.
  - `AUTHORIZED_ISSUER`: Scoped credential issuance & bulk upload.
  - `STUDENT`: Credential Wallet, Smart Academic Portfolio, Consent & SD-JWT Sharing, Correction Requests, Activity History.
  - `EMPLOYER`: Consent requests & verification history.

## 12. Installation & 13. Local Development Guide
```bash
npm ci
npm run build --workspace=packages/shared-types
cd apps/backend && npx prisma generate && npx prisma migrate deploy && npm run db:seed
npm run dev
```

## 14. Staging Deployment Guide
- **Branch**: `staging` (auto-deploys Backend to Render and Frontend to Vercel).
- **Startup**: `apps/backend/Dockerfile` runs `npx prisma migrate deploy && node dist/prisma/seed.js && node dist/main`.

## 15. Security & 16. Testing Documentation
- Argon2id password hashing, JWT access/refresh rotation with reuse detection, `Helmet`, `ThrottlerGuard`, strict `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true`), SHA-256 hashed invitation tokens, API keys, and webhook secrets.
- Automated suites: Backend Jest (`27` suites, `70` tests), Frontend `node --test` (`2` suites, `9` tests) + `tsc -b && vite build`, Hardhat (`34` tests).

## 17. Known Limitations & Redis/Storage Evaluation
- **Redis**: Currently disconnected on Render free tier (falls back to `setImmediate` in-process queue). **Recommended**: Upstash Redis (free tier up to 10K commands/day, TLS `rediss://`) or Render Key Value (`REDIS_URL`).
- **Storage**: Currently `STORAGE_PROVIDER=local` (`./uploads`, ephemeral on Render container restarts). **Recommended**: Cloudflare R2 (10 GB/month free, zero egress, S3-compatible) or AWS S3 with `STORAGE_PROVIDER=s3`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.

## 18. Production Readiness Checklist
| Area | Status | Action Required |
|---|---|---|
| Environment Isolation | Completed | Separate `main` (prod) vs `staging` branches and DBs |
| Additive Migrations | Completed | `prisma migrate deploy` in Docker entrypoint |
| Security Headers, CORS, Rate Limiting | Completed | Configured in `main.ts` and `app.module.ts` |
| Persistent Storage (S3/R2) | Requires External Service | Provision R2/S3 bucket & set `STORAGE_PROVIDER=s3` |
| Managed Redis (BullMQ) | Requires External Service | Provision Upstash/Render Redis & set `REDIS_URL` |
| Secret & Signer Rotation | Requires User Approval | Rotate `VC_ED25519_PRIVATE_KEY`, `METRICS_BEARER_TOKEN`, and on-chain `ISSUER_PRIVATE_KEY` |
| Automated Backups & Error Tracking | Needs Configuration | Enable Neon PITR backups & Sentry DSN |

## 19. ERP Machine-to-Machine API (`/api/v3/erp`)
- **Authentication**: `x-api-key` header validated by `ApiKeyGuard` using SHA-256 + `crypto.timingSafeEqual`.
- **Isolation & Scoping**: Keys are scoped to their issuing `institutionId` (`certificates:read`, `certificates:issue`), enforce per-key `rateLimitPerMin`, and log `ERP_API_KEY_USED` audit events.
- **Endpoints**: `GET /api/v3/erp/certificates`, `GET /api/v3/erp/certificates/:id`, `POST /api/v3/erp/certificates`.

## 20. Database Backup & Recovery (Neon PostgreSQL)
- **Neon PITR**: Neon free tier provides 24-hour branch/history retention; Neon Launch/Scale plans provide 7–30 day Point-in-Time Recovery (PITR).
- **Restore Test Plan (Staging Only)**: Create a Neon branch from a prior timestamp, point a staging test instance to the branch `DATABASE_URL`, and verify `certificates`, `certificate_transactions`, and `audit_logs` counts before discarding the branch.
- **Migration Rollback**: Prisma migrations are forward-only; any schema rollback must use a new additive/compensating SQL migration rather than `prisma migrate reset`.

## 21. Secret & Blockchain Signer Rotation Plan (Requires User Approval)
1. **`VC_ED25519_PRIVATE_KEY`**: Publish both the retiring public key and the new public key in `/api/v3/vc/did-document` (`verificationMethod` array) so previously issued credentials continue verifying while new credentials sign with the new key ID.
2. **`METRICS_BEARER_TOKEN`**: Generate a 64-hex token, update `METRICS_BEARER_TOKEN` in Render, and update Prometheus scraper Authorization headers.
3. **`ISSUER_PRIVATE_KEY` (`0x651025A34194D2C90bA9331a7a4B8Fc74954032f`)**:
   - Wallet `0x651025A34194D2C90bA9331a7a4B8Fc74954032f` currently holds `DEFAULT_ADMIN_ROLE`, `PLATFORM_ADMIN_ROLE`, `INSTITUTION_ADMIN_ROLE`, `AUTHORIZED_ISSUER_ROLE`, and `PAUSER_ROLE` on V3 (`0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`).
   - **Safe Rotation Sequence**: (a) Generate new Sepolia wallet & fund with SepoliaETH; (b) Grant V3 roles to new wallet; (c) Update `ISSUER_PRIVATE_KEY` in Render & redeploy; (d) Verify `GET /api/v3/blockchain/network` shows new `signerAddress`; (e) Revoke roles from `0x651025A34194D2C90bA9331a7a4B8Fc74954032f` only after confirming the new signer works.
