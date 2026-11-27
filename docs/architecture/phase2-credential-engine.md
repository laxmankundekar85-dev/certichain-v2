# CertiChain V3 — Phase 2: Advanced Credential Engine

## Overview

Phase 2 transforms CertiChain's certificate issuance flow into a reusable, multi-tenant **Credential Management Engine** under `/api/v3/*`, while preserving 100% backward compatibility with V2 `/api/*` endpoints and the existing V2 Sepolia smart contract (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`).

## 1. Credential Types (`CredentialTypesModule`)

On startup (`OnModuleInit`), the backend ensures all 12 system credential types exist in `credential_type_definitions`:

1. `DEGREE` — Degree Certificate
2. `DIPLOMA` — Diploma Certificate
3. `COURSE_COMPLETION` — Course Completion Certificate
4. `TRAINING` — Training Certificate
5. `INTERNSHIP` — Internship Certificate
6. `ACHIEVEMENT` — Achievement Certificate
7. `PROFESSIONAL_CERTIFICATION` — Professional Certification
8. `ACADEMIC_TRANSCRIPT` — Academic Transcript
9. `PARTICIPATION` — Participation Certificate
10. `RESEARCH_PROJECT` — Research and Project Certificate
11. `SKILL_CREDENTIAL` — Skill Credential
12. `CUSTOM` — Custom Institution Credential

Institutions can also create and toggle institution-scoped custom types without affecting other institutions.

## 2. Credential Schema Engine (`CredentialSchemasModule`)

- Supports 9 safe field types: `text`, `number`, `date`, `email`, `url`, `boolean`, `select`, `multiselect`, `textarea`.
- No executable code is permitted in schema definitions; field definitions and credential payloads are validated server-side with Zod (`schema-validator.util.ts`).
- Updating a schema that has already been used by issued credentials forks a new `CredentialSchemaVersion` so historical credentials retain their exact validation schema.

## 3. Versioned Credential Template Builder (`CredentialTemplatesModule`)

- Supports `LANDSCAPE` and `PORTRAIT` layouts, custom `primaryColor` and `accentColor`, `footerText`, uploaded `logo` and `signature` PNG/JPEG branding assets stored via `StorageService`, and dynamic fields.
- Live PDF previews are rendered via `PdfService.generateTemplatedPdf()`.
- **Immutability Rule:** Editing a template whose latest version is published (`isPublished = true`) or already referenced by an issued certificate automatically forks a new `CredentialTemplateVersion` (`version + 1`).
- Templates referenced by issued certificates or previously published are archived (`ARCHIVED`) rather than hard-deleted.

## 4. Credential Lifecycle Engine (`CredentialLifecycleModule`)

Supported `CertificateStatus` values:
- `PENDING` → `ISSUED` / `ACTIVE` / `FAILED`
- `ISSUED` → `ACTIVE` / `SUSPENDED` / `REVOKED` / `EXPIRED` / `SUPERSEDED`
- `ACTIVE` → `SUSPENDED` / `REVOKED` / `EXPIRED` / `SUPERSEDED`
- `SUSPENDED` → `REINSTATED` / `REVOKED`
- `REINSTATED` → `SUSPENDED` / `REVOKED` / `EXPIRED` / `SUPERSEDED`
- `EXPIRED` → `SUPERSEDED` / `REVOKED`
- Terminal states: `REVOKED`, `SUPERSEDED`, `FAILED`

### Verification Behavior
`VerificationService` checks both on-chain integrity and V3 lifecycle states:
- `SUSPENDED` → returns `VerificationResult.SUSPENDED`
- `SUPERSEDED` → returns `VerificationResult.SUPERSEDED`
- `EXPIRED` or `expiresAt < now` → returns `VerificationResult.EXPIRED` (even before the scheduled `expireStaleCredentials` job updates the database row)
- `REINSTATED` → treated as active if the on-chain hash and issuer are valid (`VerificationResult.VERIFIED`).

