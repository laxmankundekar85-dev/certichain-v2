# CertiChain V3 — Phase 3: Bulk Credential Issuance & Issuer Management

## 1. Issuer Invitation & Onboarding Sequence

```mermaid
sequenceDiagram
    actor Admin as Institution Admin
    participant API as IssuersController / Service
    participant DB as PostgreSQL (Prisma)
    participant Notify as NotificationsService
    actor Issuer as Invited Issuer

    Admin->>API: POST /api/v3/issuers/invitations (email, permissions)
    API->>DB: Check no duplicate active PENDING invite
    API->>API: Generate 32-byte token + SHA-256 tokenHash
    API->>DB: Save IssuerInvitation (tokenHash only, expiresAt)
    API->>Notify: Send invite link with raw token
    Issuer->>API: POST /api/v3/issuers/invitations/accept (token, password)
    API->>DB: Lookup by SHA-256(token), check PENDING & not expired
    API->>DB: Tx: Create User (AUTHORIZED_ISSUER), Issuer, Permissions, mark ACCEPTED
    API->>Notify: Welcome notification
```

## 2. Bulk Credential Issuance Sequence

```mermaid
sequenceDiagram
    actor User as Admin / Authorized Issuer
    participant API as BulkIssuanceController
    participant Val as BatchValidationService
    participant Worker as BatchWorkerService (BullMQ / Fallback)
    participant PDF as PdfService & QrService
    participant Store as StorageService
    participant Chain as BlockchainService (V2 Contract)
    participant DB as PostgreSQL

    User->>API: POST /api/v3/batches (type, published template)
    User->>API: POST /api/v3/batches/:id/upload (CSV/XLSX)
    API->>Val: Parse via ExcelJS + sanitize formulas
    API->>Store: Store original upload securely
    User->>API: POST /api/v3/batches/:id/validate (columnMapping)
    Val->>DB: Persist CredentialBatchItem rows with idempotencyKey
    User->>API: POST /api/v3/batches/:id/confirm
    API->>Worker: Enqueue BatchJobPayload
    loop Controlled Concurrency (default 2)
        Worker->>DB: Check item idempotency & existing Certificate
        Worker->>PDF: Generate QR + Templated PDF & SHA-256
        Worker->>Store: Save QR PNG + PDF bytes
        Worker->>Chain: getCertificate() check before issueCertificate()
        Worker->>DB: Mark Certificate ACTIVE & BatchItem COMPLETED
    end
```

## 3. Security Controls
- **Raw Tokens Never Stored:** `issuer_invitations.token_hash` stores only SHA-256 digests; invitations are single-use and time-bounded.
- **No Private Keys:** Wallet verification uses `ethers.verifyMessage(challenge, signature)` and never requests or stores private keys.
- **Spreadsheet Formula Injection Protection:** `BatchValidationService.sanitizeCell` strips leading `=`, `+`, `-`, `@`, `\t`, `\r` on ingest, and `BatchReportService.escapeSpreadsheetOutput` escapes dangerous prefixes on CSV/XLSX export.
- **Institution & Permission Isolation:** `AuthorizedIssuer` users can only issue credential types explicitly granted in `issuer_credential_permissions` within their own `institutionId`.

