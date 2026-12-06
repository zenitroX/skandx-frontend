-- Candidate confirmation is added with the staff review and publication rules.

ALTER TABLE public.auction_import_jobs
    ADD COLUMN IF NOT EXISTS input_mode TEXT NOT NULL DEFAULT 'pdf'
        CHECK (input_mode IN ('pdf', 'structured'));

ALTER TABLE public.auction_properties
    ADD COLUMN IF NOT EXISTS source_listing_url TEXT;

CREATE TABLE IF NOT EXISTS public.auction_import_candidates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    import_id UUID NOT NULL REFERENCES public.auction_import_jobs(id),
    source TEXT NOT NULL,
    external_ref TEXT NOT NULL,
    fields JSONB NOT NULL,
    property_id TEXT REFERENCES public.auction_properties(id) ON DELETE SET NULL,
    confirmed_at TIMESTAMPTZ,
    confirmed_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(source, external_ref)
);

CREATE INDEX IF NOT EXISTS auction_import_candidates_open
    ON public.auction_import_candidates (created_at DESC, id)
    WHERE confirmed_at IS NULL;
ALTER TABLE public.auction_import_candidates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auction_import_candidates FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.auction_import_candidates TO service_role;

CREATE TABLE IF NOT EXISTS public.auction_failed_notices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    import_id UUID NOT NULL REFERENCES public.auction_import_jobs(id),
    source TEXT NOT NULL,
    row_number INTEGER NOT NULL,
    source_url TEXT,
    failure_reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'retrying', 'resolved', 'dismissed')),
    handled_by TEXT,
    dismissal_reason TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (import_id, row_number)
);

CREATE INDEX IF NOT EXISTS auction_failed_notices_queue
    ON public.auction_failed_notices (source, status, updated_at DESC, id);
ALTER TABLE public.auction_failed_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auction_failed_notices FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.auction_failed_notices TO service_role;

ALTER TABLE public.auction_import_jobs
    ADD COLUMN IF NOT EXISTS retry_notice_id UUID REFERENCES public.auction_failed_notices(id),
    ADD COLUMN IF NOT EXISTS retry_notice_url TEXT;

CREATE OR REPLACE FUNCTION public.handle_failed_auction_notice(
    notice_id UUID, source_name TEXT, operation TEXT, actor TEXT, reason TEXT, retry_url TEXT
) RETURNS JSONB LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    notice auction_failed_notices%ROWTYPE;
    job auction_import_jobs%ROWTYPE;
BEGIN
    SELECT * INTO notice FROM auction_failed_notices
    WHERE id = notice_id AND source = source_name AND status = 'open'
    FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;

    IF operation = 'dismiss' AND length(btrim(coalesce(reason, ''))) BETWEEN 1 AND 1000 THEN
        UPDATE auction_failed_notices
        SET status = 'dismissed', handled_by = actor, dismissal_reason = reason, updated_at = now()
        WHERE id = notice_id;
        RETURN jsonb_build_object('status', 'dismissed');
    ELSIF operation = 'retry' AND retry_url IS NOT NULL THEN
        INSERT INTO auction_import_jobs (source, requested_by, retry_notice_id, retry_notice_url)
        VALUES (source_name, actor, notice_id, retry_url) RETURNING * INTO job;
        UPDATE auction_failed_notices
        SET status = 'retrying', handled_by = actor, updated_at = now()
        WHERE id = notice_id;
        RETURN jsonb_build_object('status', 'retrying', 'job', to_jsonb(job));
    END IF;
    RAISE EXCEPTION 'Invalid failed notice action';
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_failed_auction_notice_retry(
    job_id UUID, expected_lease TIMESTAMPTZ, retry_result JSONB, failure TEXT
) RETURNS BOOLEAN LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    target_notice UUID;
BEGIN
    UPDATE auction_import_jobs AS j
    SET status = CASE WHEN failure IS NULL THEN 'completed' ELSE 'failed' END, result = retry_result
    WHERE j.id = job_id AND j.lease_until = expected_lease AND j.status = 'running'
      AND j.retry_notice_id IS NOT NULL
    RETURNING j.retry_notice_id INTO target_notice;
    IF NOT FOUND THEN RETURN FALSE; END IF;

    UPDATE auction_failed_notices
    SET status = CASE WHEN failure IS NULL THEN 'resolved' ELSE 'open' END,
        failure_reason = coalesce(failure, failure_reason), updated_at = now()
    WHERE id = target_notice;
    RETURN TRUE;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_failed_auction_notice(UUID, TEXT, TEXT, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_failed_auction_notice(UUID, TEXT, TEXT, TEXT, TEXT, TEXT)
    TO service_role;
REVOKE EXECUTE ON FUNCTION public.finish_failed_auction_notice_retry(UUID, TIMESTAMPTZ, JSONB, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_failed_auction_notice_retry(UUID, TIMESTAMPTZ, JSONB, TEXT)
    TO service_role;
