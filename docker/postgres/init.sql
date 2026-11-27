-- PostgreSQL initialization script
-- Runs only on first container start (when postgres_data volume is empty)

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- For fast text search

-- Verify setup
SELECT version();

