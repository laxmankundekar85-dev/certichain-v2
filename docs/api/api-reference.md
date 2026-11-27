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

