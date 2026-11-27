# CertiChain V3 — Phase 1: Foundation & Reliability

## Implemented Improvements

1. **Redis Connectivity & Safe Fallback (`HealthController`, `CertificateIssuanceJobService`)**
   - Supports `REDIS_URL` (including `rediss://` TLS for Render Key Value / Upstash) as well as `REDIS_HOST`/`REDIS_PORT`.
   - When Redis is available, `CertificateIssuanceJobService` uses a durable BullMQ queue (`certificate-issuance`) with exponential backoff retries.
   - When Redis is unavailable in local development, it falls back cleanly to an in-process async runner without blocking startup.
2. **Health Probes (`GET /api/health`, `/api/health/live`, `/api/health/ready`, `/api/health/ping`)**
   - Separates liveness (`/live`) from database readiness (`/ready`) without exposing secrets or internal URLs.
3. **Blockchain Transaction Reconciliation & Idempotency (`ReconciliationService`)**
   - `certificate_transactions.idempotency_key` prevents duplicate submissions.
   - `ReconciliationService` periodically checks stale `PENDING`/`SUBMITTED` transactions via receipt lookup and on-chain `getCertificate()` without re-submitting already-mined transactions.
4. **Authentication Hardening (`AuthService`, `refresh_tokens`)**
   - Refresh tokens are hashed (SHA-256) and stored in `refresh_tokens` with rotation on `/api/auth/refresh`, reuse detection (revokes all sessions if a rotated token is replayed), and revocation on `/api/auth/logout`.
   - Brute-force lockout (`AUTH_MAX_FAILED_ATTEMPTS=5`, `AUTH_LOCKOUT_MINUTES=15`) returns HTTP `429`.
5. **Correlation IDs (`requestIdMiddleware`, `AsyncLocalStorage`)**
   - Propagates `x-request-id` across HTTP logs and `audit_logs.correlation_id`.
6. **S3-Compatible Storage (`StorageService`)**
   - Preserves `STORAGE_PROVIDER=local` while adding `STORAGE_PROVIDER=s3` (AWS S3 / Cloudflare R2 / MinIO) with AES256 server-side encryption and short-lived signed URLs.

