# CertiChain V2 — PostgreSQL Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o| institution_admin_mappings : "maps to"
    institutions ||--o| institution_admin_mappings : "managed by"
    users ||--o| students : "profile"
    institutions ||--o{ students : "enrolls"
    students ||--o{ certificates : "receives"
    institutions ||--o{ certificates : "issues"
    certificates ||--o{ certificate_transactions : "tracks"
    certificates ||--o| revocation_logs : "revoked in"
    users ||--o{ revocation_logs : "revoked by"
    users ||--o{ audit_logs : "performs"
    credential_type_definitions ||--o{ credential_schemas : "defines"
    credential_type_definitions ||--o{ credential_templates : "styles"
    credential_schemas ||--o{ credential_schema_versions : "versions"
    credential_templates ||--o{ credential_template_versions : "versions"
    credential_template_versions ||--o{ certificates : "rendered by"
    credential_schema_versions ||--o{ certificates : "validated by"
    certificates ||--o{ credential_status_history : "lifecycle"
    certificates ||--o{ credential_relationships : "supersedes"
    institutions ||--o{ issuers : "authorizes"
    users ||--o| issuers : "issuer profile"
    issuers ||--o{ issuer_credential_permissions : "scoped to"
    issuers ||--o{ issuer_wallet_history : "wallet log"
    institutions ||--o{ issuer_invitations : "invites"
    institutions ||--o{ credential_batches : "runs"
    credential_batches ||--o{ credential_batch_items : "contains"
    credential_batches ||--o{ batch_processing_attempts : "attempts"
```

## Key Design Rules
- **Institution Isolation:** `students`, `certificates`, `credential_type_definitions`, `credential_schemas`, and `credential_templates` reference `institution_id`, and backend services always derive `institutionId` from the authenticated JWT user.
- **Transaction vs Certificate Status:** `certificate_transactions.tx_status` (`PENDING`, `SUBMITTED`, `CONFIRMED`, `FAILED`) is tracked separately from `certificates.status` (`PENDING`, `ISSUED`, `ACTIVE`, `SUSPENDED`, `REINSTATED`, `REVOKED`, `EXPIRED`, `SUPERSEDED`, `FAILED`).
- **Immutable Published Versions:** Updating a published or previously used template/schema creates a new version instead of mutating historical versions referenced by issued `certificates`.
- **Append-Only Audit & Status Logs:** `audit_logs` and `credential_status_history` have no `updated_at` column and are never mutated or deleted by application code.

