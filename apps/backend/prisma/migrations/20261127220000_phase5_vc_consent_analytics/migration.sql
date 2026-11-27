-- Phase 5: W3C VC Sharing, Candidate Consent & Employer Portal (Additive)

DO $$ BEGIN
  CREATE TYPE "ConsentStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "credential_share_tokens" (
  "id" TEXT NOT NULL,
  "certificate_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "disclosed_fields" JSONB NOT NULL,
  "sd_jwt_presentation" TEXT NOT NULL,
  "recipient_email" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "access_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "credential_share_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "credential_share_tokens_token_hash_key" ON "credential_share_tokens"("token_hash");
CREATE INDEX IF NOT EXISTS "credential_share_tokens_student_id_idx" ON "credential_share_tokens"("student_id");
CREATE INDEX IF NOT EXISTS "credential_share_tokens_certificate_id_idx" ON "credential_share_tokens"("certificate_id");
CREATE INDEX IF NOT EXISTS "credential_share_tokens_expires_at_idx" ON "credential_share_tokens"("expires_at");

CREATE TABLE IF NOT EXISTS "employer_verification_requests" (
  "id" TEXT NOT NULL,
  "employer_user_id" TEXT NOT NULL,
  "employer_email" TEXT NOT NULL,
  "employer_org" TEXT,
  "certificate_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "requested_fields" JSONB NOT NULL,
  "reason" TEXT,
  "status" "ConsentStatus" NOT NULL DEFAULT 'PENDING',
  "share_token_id" TEXT,
  "responded_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employer_verification_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "employer_verification_requests_employer_user_id_idx" ON "employer_verification_requests"("employer_user_id");
CREATE INDEX IF NOT EXISTS "employer_verification_requests_student_id_idx" ON "employer_verification_requests"("student_id");
CREATE INDEX IF NOT EXISTS "employer_verification_requests_status_idx" ON "employer_verification_requests"("status");

CREATE TABLE IF NOT EXISTS "employer_verification_history" (
  "id" TEXT NOT NULL,
  "employer_user_id" TEXT NOT NULL,
  "certificate_id" TEXT NOT NULL,
  "verification_mode" TEXT NOT NULL,
  "result" TEXT NOT NULL,
  "verified_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employer_verification_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "employer_verification_history_employer_user_id_idx" ON "employer_verification_history"("employer_user_id");
CREATE INDEX IF NOT EXISTS "employer_verification_history_certificate_id_idx" ON "employer_verification_history"("certificate_id");

