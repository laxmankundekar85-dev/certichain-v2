# CertiChain V3 — Phase 5.7: Staging Deployment Preparation & Preflight Audit

**Date:** 2026-11-27  
**Status:** Prepared locally; **NO staging/production deployments or Git pushes executed.**

---

## 1. Staging Architecture

- **Frontend (Vercel Staging Preview/Project):** React 18 + Vite SPA (`apps/frontend`, `vercel.json` SPA rewrites) pointing `VITE_API_BASE_URL` to the staging backend.
- **Backend (Render Staging Blueprint — [render.staging.yaml](file:///r:/certichain/render.staging.yaml)):** NestJS Docker service (`certichain-backend-staging`) isolated from production (`render.yaml` untouched).
- **Database:** Separate staging PostgreSQL 16 instance (`certichain-staging-db` / `certichain_staging`).
- **Blockchain:** Ethereum Sepolia (Chain ID `11155111`) with existing V2 (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`) and V3 (`0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`) contracts.
- **Storage & Queue:** Local or separate staging S3 bucket (`STORAGE_PROVIDER=s3`); optional Redis (`REDIS_URL`) with safe in-process fallback.
- **Observability & Email:** Prometheus `/api/metrics` protected by `METRICS_BEARER_TOKEN`; configurable SMTP via `nodemailer` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`).

---

## 2. Infrastructure Requirements

- Node.js 20 Alpine Docker runtime (`apps/backend/Dockerfile`).
- PostgreSQL 16 with `DATABASE_URL`.
- Sepolia RPC endpoint (`SEPOLIA_RPC_URL` / `BLOCKCHAIN_RPC_URL`) + funded Sepolia test signer (`BLOCKCHAIN_SIGNER_PRIVATE_KEY` / `ISSUER_PRIVATE_KEY`).
- Optional Redis 7+ for BullMQ distributed queues.

---

## 3. Required Staging Environment Variables

| Variable | Purpose | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Enables fail-fast secret checks & disables Swagger UI |
| `DATABASE_URL` | Staging PostgreSQL connection | Isolated from production DB |
| `SEPOLIA_RPC_URL` / `BLOCKCHAIN_RPC_URL` | Sepolia JSON-RPC | Chain ID `11155111` |
| `CONTRACT_V2_ADDRESS` / `CONTRACT_ADDRESS` | `0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f` | Preserved V2 |
| `CONTRACT_V3_ADDRESS` | `0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5` | Deployed V3 |
| `BLOCKCHAIN_SIGNER_PRIVATE_KEY` / `ISSUER_PRIVATE_KEY` | Sepolia test signer | Never expose or use mainnet funds |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | 64+ char CSPRNG secrets | Independent rotation |
| `VC_ED25519_PRIVATE_KEY` | Dedicated Ed25519 PKCS8 PEM | Required when `NODE_ENV=production` |
| `METRICS_BEARER_TOKEN` | >= 16 char bearer token | Protects `/api/metrics` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Staging SMTP provider | E.g. Mailtrap/Resend/SES sandbox |
| `FRONTEND_URL`, `CORS_ORIGIN` | Staging frontend URL(s) | Comma-separated origins supported in `main.ts` |

---

## 4. Database Migration Procedure

All 6 migrations are **additive-only** (zero destructive drops/truncates):
1. `init`
2. `phase1_reliability`
3. `phase2_credential_engine`
4. `phase3_issuers_and_batches`
5. `phase4_blockchain_v3`
6. `phase5_vc_consent_analytics`

Pre-migration backup & apply commands (execute only after approval):
```bash
pg_dump "$STAGING_DATABASE_URL" > staging-backup-$(date +%Y%m%d).sql
cd apps/backend && npx prisma migrate deploy
```

---

## 5. Security Checklist

- [x] Synthetic test accounts & test credentials only (no real student PII).
- [x] `NODE_ENV=production` fail-fast validation for `VC_ED25519_PRIVATE_KEY`, `METRICS_BEARER_TOKEN`, and `CONTRACT_ADDRESS`.
- [x] `CORS_ORIGIN` + `FRONTEND_URL` explicit allowlist; `httpOnly` + `secure` + `sameSite: none` refresh cookies in HTTPS staging/prod.
- [x] `VITE_*` frontend variables contain zero secrets.
- [x] Remaining 12 high / 11 moderate transitive npm advisories (NestJS 10 / Prisma 6 / Zod 3) documented in [phase5.6-security-and-standards-readiness.md](file:///r:/certichain/docs/security/phase5.6-security-and-standards-readiness.md). Staging is **not** classified as production-ready until those maintenance items and live staging smoke tests complete.

---

## 6. Health-Check & Smoke Verification Procedure (Post-Deploy)

```bash
curl -sf https://<staging-backend>/api/health/ping
curl -sf https://<staging-backend>/api/health/ready
curl -sf -H "Authorization: Bearer $METRICS_BEARER_TOKEN" https://<staging-backend>/api/metrics | head -n 20
curl -sf https://<staging-backend>/api/v3/vc/did-document
```

---

## 7. Rollback Procedure

1. **Backend:** Revert Render service to previous Docker image / commit; do not drop additive DB tables.
2. **Database:** Restore `staging-backup-YYYYMMDD.sql` if schema rollback is required.
3. **Frontend:** Instant rollback to previous Vercel deployment in Vercel Dashboard.
4. **Blockchain:** V2 (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`) and V3 (`0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`) contracts are immutable; set `CONTRACT_V3_ADDRESS=0x0000000000000000000000000000000000000000` to fall back to V2-only routing if needed.

---

## 8. Commands to Execute Only After Explicit Approval

1. Provision staging Render Blueprint (`render.staging.yaml`) and staging Vercel project.
2. Set all secrets in Render/Vercel dashboards.
3. Push approved branch and trigger staging deploy.
4. Run `npx prisma migrate deploy` (automatic in `apps/backend/Dockerfile` CMD) and execute Section 6 health checks.

