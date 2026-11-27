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
```

## Key Design Rules
- **Institution Isolation:** `students` and `certificates` both reference `institution_id`, and backend services always derive `institutionId` from the authenticated JWT user.
- **Transaction vs Certificate Status:** `certificate_transactions.tx_status` (`PENDING`, `SUBMITTED`, `CONFIRMED`, `FAILED`) is tracked separately from `certificates.status` (`PENDING`, `ACTIVE`, `REVOKED`, `FAILED`).
- **Append-Only Audit Logs:** `audit_logs` has no `updated_at` column and is never mutated or deleted by application code.

