-- DDL Migration: 008_scrape_schedule_settings.sql
-- Stores admin-configurable auto-scrape schedule (enabled, interval_hours, portal)
-- so admins can change the schedule from the Admin Desk without editing YAML.

CREATE TABLE IF NOT EXISTS scrape_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    interval_hours INTEGER NOT NULL DEFAULT 8 CHECK (interval_hours IN (1, 4, 6, 8, 12, 24)),
    portal TEXT NOT NULL DEFAULT 'all',
    last_scheduled_run_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by TEXT
);

INSERT INTO scrape_settings (id, enabled, interval_hours, portal)
VALUES ('default', TRUE, 8, 'all')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE scrape_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service Role Full Access Scrape Settings" ON scrape_settings;
CREATE POLICY "Service Role Full Access Scrape Settings" ON scrape_settings
    FOR ALL USING (auth.role() = 'service_role');
