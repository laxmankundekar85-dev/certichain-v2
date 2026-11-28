-- Phase 6: Additive Enterprise Features Migration (Safe, Non-Destructive)

-- 1. Additive columns on institutions
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "institution_code" TEXT;
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "institution_type" TEXT;
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "country" TEXT;
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "state" TEXT;
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "city" TEXT;
ALTER TABLE "institutions" ADD COLUMN IF NOT EXISTS "verification_docs" JSONB;

-- 2. New Enums
DO $$ BEGIN
  CREATE TYPE "CorrectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "WorkflowApprovalStatus" AS ENUM ('PENDING_COORDINATOR', 'PENDING_ADMIN', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "FraudAlertStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED', 'ESCALATED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "FraudSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Institution Admin Invitations
CREATE TABLE IF NOT EXISTS "institution_admin_invitations" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "accepted_at" TIMESTAMP(3),
  "invited_by_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "institution_admin_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "institution_admin_invitations_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "institution_admin_invitations_token_hash_key" ON "institution_admin_invitations"("token_hash");
CREATE INDEX IF NOT EXISTS "institution_admin_invitations_institution_id_idx" ON "institution_admin_invitations"("institution_id");
CREATE INDEX IF NOT EXISTS "institution_admin_invitations_email_idx" ON "institution_admin_invitations"("email");
CREATE INDEX IF NOT EXISTS "institution_admin_invitations_status_idx" ON "institution_admin_invitations"("status");

-- 4. Department Management (Departments, Programs, Academic Years)
CREATE TABLE IF NOT EXISTS "departments" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "head_name" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "departments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "departments_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "departments_institution_id_code_key" ON "departments"("institution_id", "code");
CREATE INDEX IF NOT EXISTS "departments_institution_id_is_active_idx" ON "departments"("institution_id", "is_active");

CREATE TABLE IF NOT EXISTS "academic_programs" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "department_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "degree_level" TEXT,
  "duration_years" INTEGER,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "academic_programs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "academic_programs_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "academic_programs_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "academic_programs_institution_id_code_key" ON "academic_programs"("institution_id", "code");
CREATE INDEX IF NOT EXISTS "academic_programs_institution_id_department_id_idx" ON "academic_programs"("institution_id", "department_id");

CREATE TABLE IF NOT EXISTS "academic_years" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "start_date" TIMESTAMP(3) NOT NULL,
  "end_date" TIMESTAMP(3) NOT NULL,
  "is_current" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "academic_years_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "academic_years_institution_id_label_key" ON "academic_years"("institution_id", "label");
CREATE INDEX IF NOT EXISTS "academic_years_institution_id_is_active_idx" ON "academic_years"("institution_id", "is_active");

-- 5. Credential Correction Requests
CREATE TABLE IF NOT EXISTS "credential_correction_requests" (
  "id" TEXT NOT NULL,
  "certificate_id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "field_name" TEXT NOT NULL,
  "current_value" TEXT NOT NULL,
  "requested_value" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "CorrectionStatus" NOT NULL DEFAULT 'PENDING',
  "reviewed_by_user_id" TEXT,
  "reviewer_notes" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "credential_correction_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "credential_correction_requests_student_id_status_idx" ON "credential_correction_requests"("student_id", "status");
CREATE INDEX IF NOT EXISTS "credential_correction_requests_institution_id_status_idx" ON "credential_correction_requests"("institution_id", "status");
CREATE INDEX IF NOT EXISTS "credential_correction_requests_certificate_id_idx" ON "credential_correction_requests"("certificate_id");

-- 6. Student Portfolio Shares
CREATE TABLE IF NOT EXISTS "student_portfolio_shares" (
  "id" TEXT NOT NULL,
  "student_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "title" TEXT NOT NULL DEFAULT 'Verified Academic Portfolio',
  "include_profile" BOOLEAN NOT NULL DEFAULT true,
  "include_skills" BOOLEAN NOT NULL DEFAULT true,
  "certificate_ids" JSONB NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "view_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "student_portfolio_shares_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "student_portfolio_shares_token_hash_key" ON "student_portfolio_shares"("token_hash");
CREATE INDEX IF NOT EXISTS "student_portfolio_shares_student_id_idx" ON "student_portfolio_shares"("student_id");
CREATE INDEX IF NOT EXISTS "student_portfolio_shares_expires_at_idx" ON "student_portfolio_shares"("expires_at");

-- 7. Multi-Level Certificate Approval Workflow
CREATE TABLE IF NOT EXISTS "certificate_approval_requests" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "request_type" TEXT NOT NULL,
  "target_id" TEXT,
  "title" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "requested_by_user_id" TEXT NOT NULL,
  "coordinator_user_id" TEXT,
  "coordinator_notes" TEXT,
  "coordinator_action_at" TIMESTAMP(3),
  "admin_user_id" TEXT,
  "admin_notes" TEXT,
  "admin_action_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "status" "WorkflowApprovalStatus" NOT NULL DEFAULT 'PENDING_COORDINATOR',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "certificate_approval_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "certificate_approval_requests_institution_id_status_idx" ON "certificate_approval_requests"("institution_id", "status");
CREATE INDEX IF NOT EXISTS "certificate_approval_requests_requested_by_user_id_idx" ON "certificate_approval_requests"("requested_by_user_id");

-- 8. Institution API Keys & Webhooks
CREATE TABLE IF NOT EXISTS "institution_api_keys" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "key_prefix" TEXT NOT NULL,
  "key_hash" TEXT NOT NULL,
  "scopes" JSONB NOT NULL,
  "rate_limit_per_min" INTEGER NOT NULL DEFAULT 60,
  "created_by_user_id" TEXT NOT NULL,
  "last_used_at" TIMESTAMP(3),
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "institution_api_keys_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "institution_api_keys_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "institution_api_keys_key_hash_key" ON "institution_api_keys"("key_hash");
CREATE INDEX IF NOT EXISTS "institution_api_keys_institution_id_idx" ON "institution_api_keys"("institution_id");

CREATE TABLE IF NOT EXISTS "institution_webhooks" (
  "id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "secret_hash" TEXT NOT NULL,
  "events" JSONB NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "institution_webhooks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "institution_webhooks_institution_id_fkey" FOREIGN KEY ("institution_id") REFERENCES "institutions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "institution_webhooks_institution_id_is_active_idx" ON "institution_webhooks"("institution_id", "is_active");

CREATE TABLE IF NOT EXISTS "webhook_delivery_logs" (
  "id" TEXT NOT NULL,
  "webhook_id" TEXT NOT NULL,
  "event" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status_code" INTEGER,
  "success" BOOLEAN NOT NULL DEFAULT false,
  "error" TEXT,
  "delivered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webhook_delivery_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webhook_delivery_logs_webhook_id_fkey" FOREIGN KEY ("webhook_id") REFERENCES "institution_webhooks"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "webhook_delivery_logs_webhook_id_delivered_at_idx" ON "webhook_delivery_logs"("webhook_id", "delivered_at");

-- 9. Fraud Alerts
CREATE TABLE IF NOT EXISTS "fraud_alerts" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "severity" "FraudSeverity" NOT NULL DEFAULT 'MEDIUM',
  "reason" TEXT NOT NULL,
  "institution_id" TEXT,
  "related_entity" TEXT,
  "metadata" JSONB,
  "status" "FraudAlertStatus" NOT NULL DEFAULT 'OPEN',
  "reviewed_by_id" TEXT,
  "review_notes" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "detected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fraud_alerts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "fraud_alerts_status_severity_idx" ON "fraud_alerts"("status", "severity");
CREATE INDEX IF NOT EXISTS "fraud_alerts_institution_id_idx" ON "fraud_alerts"("institution_id");
CREATE INDEX IF NOT EXISTS "fraud_alerts_detected_at_idx" ON "fraud_alerts"("detected_at");

-- 10. In-App Smart Notifications
CREATE TABLE IF NOT EXISTS "notifications" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'INFO',
  "link" TEXT,
  "dedupe_key" TEXT,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");
CREATE INDEX IF NOT EXISTS "notifications_dedupe_key_idx" ON "notifications"("dedupe_key");
