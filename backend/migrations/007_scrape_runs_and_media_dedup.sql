-- DDL Migration: 007_scrape_runs_and_media_dedup.sql
-- Decouples ingestion job tracking into scrape_runs, allows NULL auction_date for noisy OCR,
-- and adds content_sha256 + storage URL columns for idempotent Storage/Postgres upserts.

-- 1. Allow auction_date to be NULL when OCR fails to parse a noisy/missing date
--    (never silently drop listings; flag as NEEDS_MANUAL_REVIEW + PENDING_ADMIN_APPROVAL).
ALTER TABLE auction_properties
    ALTER COLUMN auction_date DROP NOT NULL;

ALTER TABLE auction_properties
    ADD COLUMN IF NOT EXISTS content_sha256 TEXT,
    ADD COLUMN IF NOT EXISTS images JSONB NOT NULL DEFAULT '[]'::JSONB,
    ADD COLUMN IF NOT EXISTS notice_pdf_url TEXT;

CREATE INDEX IF NOT EXISTS idx_auction_content_sha256 ON auction_properties (content_sha256);
CREATE INDEX IF NOT EXISTS idx_auction_source_pdf_url ON auction_properties (source_pdf_url);

-- 2. Scrape Runs tracking table for decoupled GitHub Actions / Cron ingestion jobs
CREATE TABLE IF NOT EXISTS scrape_runs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    trigger_source TEXT NOT NULL DEFAULT 'manual', -- 'schedule', 'workflow_dispatch', 'admin_api', 'cli'
    portal TEXT NOT NULL DEFAULT 'all',
    status TEXT NOT NULL DEFAULT 'queued',         -- 'queued', 'running', 'completed', 'failed'
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    listings_scraped INTEGER NOT NULL DEFAULT 0,
    listings_skipped INTEGER NOT NULL DEFAULT 0,
    source_results JSONB NOT NULL DEFAULT '{}'::JSONB,
    error_summary TEXT,
    github_run_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_scrape_runs_started_at ON scrape_runs (started_at DESC);
CREATE INDEX IF NOT EXISTS idx_scrape_runs_status ON scrape_runs (status);

ALTER TABLE scrape_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service Role Full Access Scrape Runs" ON scrape_runs;
CREATE POLICY "Service Role Full Access Scrape Runs" ON scrape_runs
    FOR ALL USING (auth.role() = 'service_role');
