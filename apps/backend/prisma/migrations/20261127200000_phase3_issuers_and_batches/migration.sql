-- Phase 3: Advanced Bulk Credential Issuance & Issuer Management (Additive Migration)

ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'AUTHORIZED_ISSUER';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'EMPLOYER';

DO $$ BEGIN
  CREATE TYPE "IssuerStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "WalletAuthStatus" AS ENUM ('UNLINKED', 'PENDING_VERIFICATION', 'VERIFIED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BatchStatus" AS ENUM (
    'UPLOADED', 'VALIDATING', 'VALIDATED', 'PROCESSING',
    'PDF_GENERATING', 'HASHING', 'STORAGE_PENDING', 'BLOCKCHAIN_PENDING', 'CONFIRMING',
    'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BatchItemStatus" AS ENUM (
    'PENDING', 'VALIDATED', 'INVALID',
    'PDF_GENERATING', 'HASHING', 'STORAGE_PENDING', 'BLOCKCHAIN_PENDING', 'CONFIRMING',
    'COMPLETED', 'FAILED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE "certificates"
  ADD COLUMN IF NOT EXISTS "issued_by_issuer_id" TEXT,
  ADD COLUMN IF NOT EXISTS "batch_item_id" TEXT;

CREATE INDEX IF NOT EXISTS "certificates_issued_by_issuer_id_idx" ON "certificates"("issued_by_issuer_id");
CREATE INDEX IF NOT EXISTS "certificates_batch_item_id_idx" ON "certificates"("batch_item_id");

CREATE TABLE IF NOT EXISTS "issuers" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "official_name" TEXT NOT NULL,
  "official_email" TEXT NOT NULL,
  "designation" TEXT,
  "department" TEXT,
  "status" "IssuerStatus" NOT NULL DEFAULT 'ACTIVE',
  "wallet_address" TEXT,
  "wallet_status" "WalletAuthStatus" NOT NULL DEFAULT 'UNLINKED',
  "wallet_challenge" TEXT,
  "wallet_challenge_expires_at" TIMESTAMP(3),
  "wallet_verified_at" TIMESTAMP(3),
  "created_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "issuers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "issuers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "issuers_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "issuers_user_id_key" ON "issuers"("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "issuers_institution_id_official_email_key" ON "issuers"("institution_id", "official_email");
CREATE INDEX IF NOT EXISTS "issuers_institution_id_idx" ON "issuers"("institution_id");
CREATE INDEX IF NOT EXISTS "issuers_status_idx" ON "issuers"("status");
CREATE INDEX IF NOT EXISTS "issuers_wallet_address_idx" ON "issuers"("wallet_address");

DO $$ BEGIN
  ALTER TABLE "certificates"
    ADD CONSTRAINT "certificates_issued_by_issuer_id_fkey"
    FOREIGN KEY ("issued_by_issuer_id") REFERENCES "issuers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "issuer_credential_permissions" (
  "id" TEXT NOT NULL,
  "issuer_id" TEXT NOT NULL,
  "credential_type_id" TEXT NOT NULL,
  "can_issue" BOOLEAN NOT NULL DEFAULT true,
  "can_revoke" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "issuer_credential_permissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "issuer_credential_permissions_issuer_id_fkey" FOREIGN KEY ("issuer_id") REFERENCES "issuers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "issuer_credential_permissions_credential_type_id_fkey" FOREIGN KEY ("credential_type_id") REFERENCES "credential_types"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "issuer_credential_permissions_issuer_id_credential_type_id_key"
  ON "issuer_credential_permissions"("issuer_id", "credential_type_id");
CREATE INDEX IF NOT EXISTS "issuer_credential_permissions_issuer_id_idx" ON "issuer_credential_permissions"("issuer_id");
CREATE INDEX IF NOT EXISTS "issuer_credential_permissions_credential_type_id_idx" ON "issuer_credential_permissions"("credential_type_id");

CREATE TABLE IF NOT EXISTS "issuer_invitations" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "designation" TEXT,
  "department" TEXT,
  "token_hash" TEXT NOT NULL,
  "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
  "credential_type_ids" JSONB NOT NULL DEFAULT '[]',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "accepted_at" TIMESTAMP(3),
  "revoked_at" TIMESTAMP(3),
  "invited_by_id" TEXT NOT NULL,
  "accepted_by_user_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "issuer_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "issuer_invitations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "issuer_invitations_token_hash_key" ON "issuer_invitations"("token_hash");
CREATE INDEX IF NOT EXISTS "issuer_invitations_institution_id_idx" ON "issuer_invitations"("institution_id");
CREATE INDEX IF NOT EXISTS "issuer_invitations_email_idx" ON "issuer_invitations"("email");
CREATE INDEX IF NOT EXISTS "issuer_invitations_status_idx" ON "issuer_invitations"("status");
CREATE INDEX IF NOT EXISTS "issuer_invitations_expires_at_idx" ON "issuer_invitations"("expires_at");

CREATE TABLE IF NOT EXISTS "issuer_wallet_history" (
  "id" TEXT NOT NULL,
  "issuer_id" TEXT NOT NULL,
  "wallet_address" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "status" "WalletAuthStatus" NOT NULL,
  "actor_user_id" TEXT,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "issuer_wallet_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "issuer_wallet_history_issuer_id_fkey" FOREIGN KEY ("issuer_id") REFERENCES "issuers"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "issuer_wallet_history_issuer_id_idx" ON "issuer_wallet_history"("issuer_id");
CREATE INDEX IF NOT EXISTS "issuer_wallet_history_created_at_idx" ON "issuer_wallet_history"("created_at");

CREATE TABLE IF NOT EXISTS "credential_batches" (
  "id" TEXT NOT NULL,
  "batch_code" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "created_by_user_id" TEXT NOT NULL,
  "issuer_id" TEXT,
  "name" TEXT NOT NULL,
  "credential_type_id" TEXT NOT NULL,
  "template_version_id" TEXT NOT NULL,
  "schema_version_id" TEXT,
  "original_file_name" TEXT,
  "upload_storage_key" TEXT,
  "file_format" TEXT,
  "column_mapping" JSONB,
  "status" "BatchStatus" NOT NULL DEFAULT 'UPLOADED',
  "total_records" INTEGER NOT NULL DEFAULT 0,
  "valid_records" INTEGER NOT NULL DEFAULT 0,
  "invalid_records" INTEGER NOT NULL DEFAULT 0,
  "processed_records" INTEGER NOT NULL DEFAULT 0,
  "success_count" INTEGER NOT NULL DEFAULT 0,
  "failed_count" INTEGER NOT NULL DEFAULT 0,
  "started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "error_summary" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "credential_batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "credential_batches_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "credential_batches_issuer_id_fkey" FOREIGN KEY ("issuer_id") REFERENCES "issuers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "credential_batches_credential_type_id_fkey" FOREIGN KEY ("credential_type_id") REFERENCES "credential_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "credential_batches_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "credential_template_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "credential_batches_schema_version_id_fkey" FOREIGN KEY ("schema_version_id") REFERENCES "credential_schema_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "credential_batches_batch_code_key" ON "credential_batches"("batch_code");
CREATE INDEX IF NOT EXISTS "credential_batches_institution_id_idx" ON "credential_batches"("institution_id");
CREATE INDEX IF NOT EXISTS "credential_batches_issuer_id_idx" ON "credential_batches"("issuer_id");
CREATE INDEX IF NOT EXISTS "credential_batches_status_idx" ON "credential_batches"("status");
CREATE INDEX IF NOT EXISTS "credential_batches_created_at_idx" ON "credential_batches"("created_at");

CREATE TABLE IF NOT EXISTS "credential_batch_items" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "row_number" INTEGER NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "student_number" TEXT NOT NULL,
  "student_name" TEXT NOT NULL,
  "student_email" TEXT NOT NULL,
  "course_name" TEXT NOT NULL,
  "grade" TEXT,
  "issue_date" DATE,
  "expires_at" TIMESTAMP(3),
  "custom_fields" JSONB,
  "raw_row" JSONB NOT NULL,
  "validation_errors" JSONB,
  "status" "BatchItemStatus" NOT NULL DEFAULT 'PENDING',
  "certificate_db_id" TEXT,
  "certificate_id" TEXT,
  "tx_hash" TEXT,
  "error_message" TEXT,
  "retry_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "credential_batch_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "credential_batch_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "credential_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "credential_batch_items_idempotency_key_key" ON "credential_batch_items"("idempotency_key");
CREATE UNIQUE INDEX IF NOT EXISTS "credential_batch_items_batch_id_row_number_key" ON "credential_batch_items"("batch_id", "row_number");
CREATE INDEX IF NOT EXISTS "credential_batch_items_batch_id_idx" ON "credential_batch_items"("batch_id");
CREATE INDEX IF NOT EXISTS "credential_batch_items_status_idx" ON "credential_batch_items"("status");
CREATE INDEX IF NOT EXISTS "credential_batch_items_certificate_id_idx" ON "credential_batch_items"("certificate_id");

CREATE TABLE IF NOT EXISTS "batch_processing_attempts" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finished_at" TIMESTAMP(3),
  "processed_count" INTEGER NOT NULL DEFAULT 0,
  "success_count" INTEGER NOT NULL DEFAULT 0,
  "failed_count" INTEGER NOT NULL DEFAULT 0,
  "error_message" TEXT,
  CONSTRAINT "batch_processing_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_processing_attempts_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "credential_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "batch_processing_attempts_batch_id_idx" ON "batch_processing_attempts"("batch_id");
