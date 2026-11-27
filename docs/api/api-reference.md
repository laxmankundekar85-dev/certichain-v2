# CertiChain V2 — REST API Reference

Interactive Swagger / OpenAPI documentation is served at **`/api/docs`** when running the backend in development mode.

## Endpoints Summary

| Module | Method & Path | Role | Purpose |
|---|---|---|---|
| Health | `GET /api/health`, `GET /api/health/ping` | Public | DB, Redis, and API health status |
| Auth | `POST /api/auth/register`, `login`, `refresh`, `logout`, `GET /api/auth/me` | Public / Auth | JWT authentication & HttpOnly refresh cookie |
| Institutions | `POST /api/institutions/register` | Public | Submit college registration request |
| Institutions | `GET /api/institutions`, `GET/PATCH /api/institutions/:id` | Super Admin / Own Admin | View or update institution |
| Institutions | `PATCH /api/institutions/:id/{approve,reject,suspend,reactivate}` | Super Admin | Onboarding & on-chain authorization |
| Students | `POST/GET /api/students`, `GET/PATCH/DELETE /api/students/:id` | Institution Admin / Student (self GET) | Institution-isolated student management |
| Certificates | `POST /api/certificates`, `GET /api/certificates`, `GET /api/certificates/:id` | Institution Admin / Student (own) | Issue PDF + SHA-256 + on-chain anchor |
| Certificates | `GET /api/certificates/:id/download`, `GET /api/certificates/:id/qr` | Owner / Admin | Download exact PDF or QR PNG |
| Certificates | `POST /api/certificates/:id/revoke` | Institution Admin (own) | Revoke certificate on-chain |
| Verification | `GET /api/verify/:certificateId`, `POST /api/verify/file`, `GET /api/verify/:certificateId/history` | Public | QR/ID/PDF verification & history |
| Analytics | `GET /api/analytics/super-admin`, `GET /api/analytics/institution` | Super Admin / Institution Admin | Dashboard metrics & trends |
| Audit | `GET /api/audit-logs`, `GET /api/audit-logs/institution` | Super Admin / Institution Admin | Paginated audit trail |

## CertiChain V3 Phase 2 Endpoints (`/api/v3/*`)

| Module | Method & Path | Role | Purpose |
|---|---|---|---|
| Credential Types | `GET/POST /api/v3/credential-types`, `PATCH /api/v3/credential-types/:id`, `PATCH /api/v3/credential-types/:id/toggle` | Super Admin / Institution Admin | List 12 system types & manage custom institution types |
| Schemas | `GET/POST /api/v3/schemas`, `GET/PATCH /api/v3/schemas/:id`, `PATCH /api/v3/schemas/:id/toggle`, `GET /api/v3/schemas/:id/versions`, `POST /api/v3/schemas/:id/validate` | Super Admin / Institution Admin | Versioned Zod-backed dynamic field schemas |
| Templates | `GET/POST /api/v3/templates`, `GET/PATCH/DELETE /api/v3/templates/:id`, `POST /api/v3/templates/:id/publish`, `POST /api/v3/templates/:id/duplicate`, `POST /api/v3/templates/:id/upload-logo`, `POST /api/v3/templates/:id/upload-signature`, `GET /api/v3/templates/:id/preview-pdf` | Super Admin / Institution Admin | Versioned template builder, branding assets & PDF preview |
| Lifecycle | `POST /api/v3/credentials/issue`, `GET /api/v3/credentials/:id/lifecycle`, `GET /api/v3/credentials/:id/history`, `POST /api/v3/credentials/:id/suspend`, `POST /api/v3/credentials/:id/reinstate`, `POST /api/v3/credentials/:id/supersede` | Institution Admin / Authorized Issuer / Student (read own) / Super Admin (read) | V3 issuance, suspension, reinstatement, superseding & history |

## CertiChain V3 Phase 3 Endpoints (`/api/v3/issuers/*` & `/api/v3/batches/*`)

| Module | Method & Path | Role | Purpose |
|---|---|---|---|
| Issuers | `GET/POST /api/v3/issuers`, `GET /api/v3/issuers/me`, `GET/PATCH /api/v3/issuers/:id`, `PATCH /api/v3/issuers/:id/permissions` | Super Admin / Institution Admin / Authorized Issuer (self) | Manage institution-scoped authorized issuers & permissions |
| Issuer Lifecycle | `POST /api/v3/issuers/:id/{activate,suspend,reactivate,revoke}`, `GET /api/v3/issuers/:id/history` | Institution Admin | Issuer status transitions & activity history |
| Invitations | `GET /api/v3/issuers/invitations/list`, `POST /api/v3/issuers/invitations`, `POST /api/v3/issuers/invitations/accept`, `POST /api/v3/issuers/invitations/:id/{resend,revoke}` | Institution Admin / Public (`accept`) | Secure SHA-256 hashed single-use issuer invitations |
| Issuer Wallet | `POST /api/v3/issuers/:id/wallet/{challenge,verify,revoke}` | Institution Admin / Authorized Issuer (self) | Ethers.js v6 signed-challenge wallet ownership verification |
| Bulk Batches | `GET /api/v3/batches/stats`, `GET/POST /api/v3/batches`, `POST /api/v3/batches/:id/upload`, `POST /api/v3/batches/:id/validate`, `GET /api/v3/batches/:id/preview`, `PATCH /api/v3/batches/:id/items/:itemId`, `POST /api/v3/batches/:id/confirm` | Super Admin (read) / Institution Admin / Authorized Issuer | CSV/XLSX upload, column mapping, validation, inline fix & confirm |
| Batch Operations | `GET /api/v3/batches/:id`, `GET /api/v3/batches/:id/progress`, `GET /api/v3/batches/:id/report`, `POST /api/v3/batches/:id/{retry,cancel}` | Super Admin (read) / Institution Admin / Authorized Issuer | Live progress polling, CSV/XLSX reports, safe retry & cancellation |

## CertiChain V3 Phase 4 Endpoints (`/api/v3/blockchain/*`)

| Module | Method & Path | Role | Purpose |
|---|---|---|---|
| Network & Contracts | `GET /api/v3/blockchain/network`, `GET /api/v3/blockchain/contracts` | Super Admin / Admin / Issuer | Active chain ID, RPC health & V2/V3 contract addresses |
| Indexer | `GET /api/v3/blockchain/indexer/status`, `POST /api/v3/blockchain/indexer/sync` | Super Admin | Block cursor status, indexed events & manual log sync |
| Institutions & Issuers | `GET /api/v3/blockchain/institutions/:id`, `POST /api/v3/blockchain/institutions/:id/{approve,suspend}`, `POST /api/v3/blockchain/issuers/{authorize,revoke}` | Super Admin / Institution Admin | On-chain V3 institution & issuer wallet management |
| Credentials & Tx | `GET /api/v3/blockchain/credentials/:id`, `POST /api/v3/blockchain/credentials/:id/{suspend,reinstate,revoke}`, `GET /api/v3/blockchain/transactions/:hash` | Public (`GET`) / Admin | Unified V2/V3/Merkle verification & V3 lifecycle sync |
| Merkle Batches | `POST /api/v3/blockchain/batches/anchor`, `GET /api/v3/blockchain/batches/:id/proof`, `POST /api/v3/blockchain/batches/verify-proof` | Admin / Issuer / Public (`GET`, `verify-proof`) | Build & anchor batch Merkle root and verify proofs |

## CertiChain V3 Phase 5 Endpoints (`/api/v3/vc/*`, `/api/v3/employer/*`, `/api/metrics`)

| Module | Method & Path | Role | Purpose |
|---|---|---|---|
| W3C VC & SD-JWT | `GET /api/v3/vc/did-document`, `GET /api/v3/vc/:certificateId`, `POST /api/v3/vc/verify`, `POST /api/v3/vc/sd-jwt/{share,verify}`, `GET /api/v3/vc/shares/my`, `POST /api/v3/vc/shares/:id/revoke`, `GET /api/v3/vc/share/:token` | Student / Admin / Public (`did-document`, `verify`, `share/:token`) | W3C Verifiable Credential export, Ed25519 verification & SD-JWT selective disclosure |
| Employer Portal | `POST /api/v3/employer/consent/request`, `GET /api/v3/employer/consent/student`, `POST /api/v3/employer/consent/:id/respond`, `GET /api/v3/employer/consent/requests`, `GET/POST /api/v3/employer/history` | Employer / Student / Super Admin | Candidate consent workflow & employer verification history |
| Observability & Analytics | `GET /api/metrics`, `GET /api/v3/observability/summary`, `GET /api/analytics/v3-intelligence` | Public (`/metrics`) / Super Admin / Institution Admin | Prometheus metrics & V3 credential intelligence |

