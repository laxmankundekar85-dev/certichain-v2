-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TemplateLayout" AS ENUM ('LANDSCAPE', 'PORTRAIT');

-- CreateEnum
CREATE TYPE "CredentialRelationshipType" AS ENUM ('SUPERSEDES');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CertificateStatus" ADD VALUE 'ISSUED';
ALTER TYPE "CertificateStatus" ADD VALUE 'SUSPENDED';
ALTER TYPE "CertificateStatus" ADD VALUE 'REINSTATED';
ALTER TYPE "CertificateStatus" ADD VALUE 'EXPIRED';
ALTER TYPE "CertificateStatus" ADD VALUE 'SUPERSEDED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "VerificationResult" ADD VALUE 'SUSPENDED';
ALTER TYPE "VerificationResult" ADD VALUE 'EXPIRED';
ALTER TYPE "VerificationResult" ADD VALUE 'SUPERSEDED';

-- AlterTable
ALTER TABLE "certificates" ADD COLUMN     "credential_type_id" TEXT,
ADD COLUMN     "custom_fields" JSONB,
ADD COLUMN     "expires_at" TIMESTAMP(3),
ADD COLUMN     "metadata" JSONB,
ADD COLUMN     "schema_version_id" TEXT,
ADD COLUMN     "template_version_id" TEXT;

-- CreateTable
CREATE TABLE "credential_types" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "institution_id" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "default_fields" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credential_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credential_schemas" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "credential_type_id" TEXT NOT NULL,
    "institution_id" TEXT,
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credential_schemas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credential_schema_versions" (
    "id" TEXT NOT NULL,
    "schema_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "fields" JSONB NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credential_schema_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credential_templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "credential_type_id" TEXT NOT NULL,
    "schema_id" TEXT,
    "institution_id" TEXT,
    "status" "TemplateStatus" NOT NULL DEFAULT 'DRAFT',
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "published_version" INTEGER,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "credential_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credential_template_versions" (
    "id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "layout" "TemplateLayout" NOT NULL DEFAULT 'LANDSCAPE',
    "primary_color" TEXT NOT NULL DEFAULT '#312e81',
    "accent_color" TEXT NOT NULL DEFAULT '#4f46e5',
    "logo_key" TEXT,
    "signature_key" TEXT,
    "footer_text" TEXT,
    "dynamic_fields" JSONB NOT NULL DEFAULT '[]',
    "layout_config" JSONB,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credential_template_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credential_status_history" (
    "id" TEXT NOT NULL,
    "certificate_id" TEXT NOT NULL,
    "institution_id" TEXT NOT NULL,
    "previous_status" "CertificateStatus" NOT NULL,
    "new_status" "CertificateStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "tx_hash" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credential_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credential_relationships" (
    "id" TEXT NOT NULL,
    "source_certificate_id" TEXT NOT NULL,
    "target_certificate_id" TEXT NOT NULL,
    "relationship_type" "CredentialRelationshipType" NOT NULL DEFAULT 'SUPERSEDES',
    "reason" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credential_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "credential_types_code_key" ON "credential_types"("code");

-- CreateIndex
CREATE INDEX "credential_types_institution_id_idx" ON "credential_types"("institution_id");

-- CreateIndex
CREATE INDEX "credential_types_is_active_idx" ON "credential_types"("is_active");

-- CreateIndex
CREATE INDEX "credential_schemas_institution_id_idx" ON "credential_schemas"("institution_id");

-- CreateIndex
CREATE INDEX "credential_schemas_credential_type_id_idx" ON "credential_schemas"("credential_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "credential_schema_versions_schema_id_version_key" ON "credential_schema_versions"("schema_id", "version");

-- CreateIndex
CREATE INDEX "credential_templates_institution_id_idx" ON "credential_templates"("institution_id");

-- CreateIndex
CREATE INDEX "credential_templates_credential_type_id_idx" ON "credential_templates"("credential_type_id");

-- CreateIndex
CREATE INDEX "credential_templates_status_idx" ON "credential_templates"("status");

-- CreateIndex
CREATE UNIQUE INDEX "credential_template_versions_template_id_version_key" ON "credential_template_versions"("template_id", "version");

-- CreateIndex
CREATE INDEX "credential_status_history_certificate_id_idx" ON "credential_status_history"("certificate_id");

-- CreateIndex
CREATE INDEX "credential_status_history_institution_id_idx" ON "credential_status_history"("institution_id");

-- CreateIndex
CREATE INDEX "credential_status_history_created_at_idx" ON "credential_status_history"("created_at");

-- CreateIndex
CREATE INDEX "credential_relationships_source_certificate_id_idx" ON "credential_relationships"("source_certificate_id");

-- CreateIndex
CREATE INDEX "credential_relationships_target_certificate_id_idx" ON "credential_relationships"("target_certificate_id");

-- CreateIndex
CREATE UNIQUE INDEX "credential_relationships_source_certificate_id_target_certi_key" ON "credential_relationships"("source_certificate_id", "target_certificate_id", "relationship_type");

-- CreateIndex
CREATE INDEX "certificates_credential_type_id_idx" ON "certificates"("credential_type_id");

-- CreateIndex
CREATE INDEX "certificates_expires_at_idx" ON "certificates"("expires_at");

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_credential_type_id_fkey" FOREIGN KEY ("credential_type_id") REFERENCES "credential_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_template_version_id_fkey" FOREIGN KEY ("template_version_id") REFERENCES "credential_template_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_schema_version_id_fkey" FOREIGN KEY ("schema_version_id") REFERENCES "credential_schema_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_schemas" ADD CONSTRAINT "credential_schemas_credential_type_id_fkey" FOREIGN KEY ("credential_type_id") REFERENCES "credential_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_schema_versions" ADD CONSTRAINT "credential_schema_versions_schema_id_fkey" FOREIGN KEY ("schema_id") REFERENCES "credential_schemas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_templates" ADD CONSTRAINT "credential_templates_credential_type_id_fkey" FOREIGN KEY ("credential_type_id") REFERENCES "credential_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_templates" ADD CONSTRAINT "credential_templates_schema_id_fkey" FOREIGN KEY ("schema_id") REFERENCES "credential_schemas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_template_versions" ADD CONSTRAINT "credential_template_versions_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "credential_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_status_history" ADD CONSTRAINT "credential_status_history_certificate_id_fkey" FOREIGN KEY ("certificate_id") REFERENCES "certificates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_relationships" ADD CONSTRAINT "credential_relationships_source_certificate_id_fkey" FOREIGN KEY ("source_certificate_id") REFERENCES "certificates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credential_relationships" ADD CONSTRAINT "credential_relationships_target_certificate_id_fkey" FOREIGN KEY ("target_certificate_id") REFERENCES "certificates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

