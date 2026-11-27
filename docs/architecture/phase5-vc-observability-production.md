# CertiChain V3 — Phase 5: W3C Verifiable Credentials, Selective Disclosure & Production Readiness

## 1. W3C Verifiable Credentials & SD-JWT Selective Disclosure
- **W3C VC (`VerifiableCredential`):** JSON-LD document signed with `Ed25519Signature2020` over a canonically sorted JSON payload, paired with `/api/v3/vc/did-document`.
- **IETF SD-JWT Selective Disclosure:** Every credential claim is salted with 128-bit randomness and hashed (`base64url(sha256(base64url([salt, key, value])))`) into `_sd` inside an EdDSA-signed JWT. Holders disclose only chosen claims (`<jwt>~<d1>~<d2>~`), and verifiers validate both the Ed25519 signature and live database revocation/expiry status.

## 2. Candidate Consent & Employer Portal
- Employers submit `EmployerVerificationRequest` specifying requested fields.
- Students approve or deny in their Wallet Consent center; approval automatically mints a time-bounded, revocable `CredentialShareToken` containing the SD-JWT presentation.

## 3. Observability & Production Readiness
- **Prometheus:** `/api/metrics` exposes default Node.js process metrics plus `certichain_http_requests_total` and `certichain_http_request_duration_seconds`.
- **Email Provider:** `NotificationsService` uses `nodemailer` when `SMTP_HOST` is configured and falls back cleanly to structured logs in development.
- **Deployment Policy:** Sepolia V3 contract deployment and production deployments remain gated behind explicit user approval.

