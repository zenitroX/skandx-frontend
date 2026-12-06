ALTER TABLE public.admin_users
    ADD COLUMN IF NOT EXISTS zenscrape_template_ids BIGINT[] NOT NULL DEFAULT '{}';

ALTER TABLE public.auction_import_jobs
    ADD COLUMN IF NOT EXISTS zenscrape_template_id BIGINT;

CREATE INDEX IF NOT EXISTS auction_import_template_history
    ON public.auction_import_jobs (zenscrape_template_id, created_at DESC);
