-- Phase 4: Blockchain V3 Indexer, Compatibility & Merkle Anchoring (Additive)

DO $$ BEGIN
  CREATE TYPE "BlockchainContractVersion" AS ENUM ('V2', 'V3');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "MerkleAnchorStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REVOKED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE "certificates"
  ADD COLUMN IF NOT EXISTS "contract_version" "BlockchainContractVersion" NOT NULL DEFAULT 'V2';

CREATE TABLE IF NOT EXISTS "blockchain_indexer_states" (
  "id" TEXT NOT NULL,
  "contract_address" TEXT NOT NULL,
  "contract_version" "BlockchainContractVersion" NOT NULL,
  "network" TEXT NOT NULL,
  "chain_id" INTEGER NOT NULL,
  "last_processed_block" BIGINT NOT NULL DEFAULT 0,
  "last_block_hash" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "blockchain_indexer_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "blockchain_indexer_states_contract_address_key"
  ON "blockchain_indexer_states"("contract_address");

CREATE TABLE IF NOT EXISTS "blockchain_event_logs" (
  "id" TEXT NOT NULL,
  "contract_address" TEXT NOT NULL,
  "network" TEXT NOT NULL,
  "event_name" TEXT NOT NULL,
  "tx_hash" TEXT NOT NULL,
  "log_index" INTEGER NOT NULL,
  "block_number" BIGINT NOT NULL,
  "block_hash" TEXT NOT NULL,
  "entity_id" TEXT,
  "payload" JSONB NOT NULL,
  "removed" BOOLEAN NOT NULL DEFAULT false,
  "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blockchain_event_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "blockchain_event_logs_tx_hash_log_index_key"
  ON "blockchain_event_logs"("tx_hash", "log_index");
CREATE INDEX IF NOT EXISTS "blockchain_event_logs_contract_address_block_number_idx"
  ON "blockchain_event_logs"("contract_address", "block_number");
CREATE INDEX IF NOT EXISTS "blockchain_event_logs_event_name_idx"
  ON "blockchain_event_logs"("event_name");
CREATE INDEX IF NOT EXISTS "blockchain_event_logs_entity_id_idx"
  ON "blockchain_event_logs"("entity_id");

CREATE TABLE IF NOT EXISTS "batch_merkle_anchors" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "institution_id" TEXT NOT NULL,
  "merkle_root" TEXT NOT NULL,
  "leaf_count" INTEGER NOT NULL,
  "tx_hash" TEXT,
  "block_number" BIGINT,
  "contract_address" TEXT,
  "status" "MerkleAnchorStatus" NOT NULL DEFAULT 'PENDING',
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "batch_merkle_anchors_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_merkle_anchors_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "credential_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "batch_merkle_anchors_batch_id_key" ON "batch_merkle_anchors"("batch_id");
CREATE INDEX IF NOT EXISTS "batch_merkle_anchors_institution_id_idx" ON "batch_merkle_anchors"("institution_id");
CREATE INDEX IF NOT EXISTS "batch_merkle_anchors_status_idx" ON "batch_merkle_anchors"("status");

CREATE TABLE IF NOT EXISTS "batch_merkle_proofs" (
  "id" TEXT NOT NULL,
  "anchor_id" TEXT NOT NULL,
  "batch_item_id" TEXT NOT NULL,
  "certificate_id" TEXT NOT NULL,
  "credential_hash" TEXT NOT NULL,
  "leaf_hash" TEXT NOT NULL,
  "proof" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "batch_merkle_proofs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "batch_merkle_proofs_anchor_id_fkey" FOREIGN KEY ("anchor_id") REFERENCES "batch_merkle_anchors"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "batch_merkle_proofs_batch_item_id_key" ON "batch_merkle_proofs"("batch_item_id");
CREATE INDEX IF NOT EXISTS "batch_merkle_proofs_anchor_id_idx" ON "batch_merkle_proofs"("anchor_id");
CREATE INDEX IF NOT EXISTS "batch_merkle_proofs_certificate_id_idx" ON "batch_merkle_proofs"("certificate_id");

