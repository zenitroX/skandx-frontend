-- Zenscrape import jobs are independent of the legacy scrape_runs and scrape_settings.

CREATE TABLE IF NOT EXISTS public.auction_import_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'running', 'completed', 'failed')),
    run_id BIGINT,
    lease_until TIMESTAMPTZ,
    result JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS auction_import_one_active_source
    ON public.auction_import_jobs (source) WHERE status IN ('queued', 'running');
ALTER TABLE public.auction_import_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auction_import_jobs FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.auction_import_jobs TO service_role;

ALTER TABLE public.auction_properties
    ADD COLUMN IF NOT EXISTS scraper_import_id UUID REFERENCES public.auction_import_jobs(id);

CREATE OR REPLACE FUNCTION public.claim_auction_import(source_name TEXT)
RETURNS SETOF public.auction_import_jobs LANGUAGE sql SET search_path = public AS $$
    UPDATE auction_import_jobs
    SET status = 'running', lease_until = now() + interval '20 minutes'
    WHERE id = (
        SELECT id FROM auction_import_jobs
        WHERE source = source_name AND (status = 'queued' OR
            (status = 'running' AND lease_until < now()))
        ORDER BY created_at
        LIMIT 1
        FOR UPDATE SKIP LOCKED
    )
    RETURNING *;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_auction_import(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_auction_import(TEXT) TO service_role;

ALTER TABLE public.auction_import_jobs
    ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS launch_requested_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS auction_import_jobs_history
    ON public.auction_import_jobs (source, created_at DESC, id);

CREATE OR REPLACE FUNCTION public.set_auction_import_timestamps()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.status = 'running' THEN
        NEW.started_at := coalesce(OLD.started_at, now());
    ELSIF NEW.status IN ('completed', 'failed') AND NEW.status IS DISTINCT FROM OLD.status THEN
        NEW.finished_at := now();
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_auction_import_timestamps ON public.auction_import_jobs;
CREATE TRIGGER set_auction_import_timestamps
BEFORE UPDATE OF status ON public.auction_import_jobs
FOR EACH ROW EXECUTE FUNCTION public.set_auction_import_timestamps();

CREATE OR REPLACE FUNCTION public.renew_auction_import_lease(job_id UUID, expected_lease TIMESTAMPTZ)
RETURNS TIMESTAMPTZ LANGUAGE sql SET search_path = public AS $$
    UPDATE auction_import_jobs AS j
    SET lease_until = now() + interval '20 minutes'
    WHERE j.id = job_id AND j.lease_until = expected_lease
      AND j.status = 'running' AND j.lease_until > now()
    RETURNING j.lease_until;
$$;

REVOKE EXECUTE ON FUNCTION public.renew_auction_import_lease(UUID, TIMESTAMPTZ)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.renew_auction_import_lease(UUID, TIMESTAMPTZ) TO service_role;
