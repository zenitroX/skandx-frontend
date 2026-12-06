DO $$
BEGIN
    IF current_setting('skandx.schema_test_upgrade', true) = 'true' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.auction_properties
            WHERE id = 'legacy-live' AND publication_status = 'PUBLISHED' AND staff_reviews = '{}'::JSONB
        ) OR NOT EXISTS (
            SELECT 1 FROM public.scrape_runs WHERE id = 'legacy-run' AND listings_scraped = 2
        ) THEN
            RAISE EXCEPTION 'The upgrade changed existing listings or scrape history';
        END IF;
    END IF;

    IF has_table_privilege('anon', 'public.auction_import_candidates', 'SELECT')
        OR has_table_privilege('authenticated', 'public.auction_failed_notices', 'SELECT')
        OR has_function_privilege('authenticated', 'public.publish_staff_property(text)', 'EXECUTE')
    THEN
        RAISE EXCEPTION 'Staff review data or publication is accessible from a browser role';
    END IF;
END;
$$;

SET ROLE service_role;

DO $$
DECLARE
    job_id UUID;
    candidate_id UUID;
    lease TIMESTAMPTZ;
    actor TEXT := 'staff@example.invalid';
    submitted JSONB := '{
        "id":"staff-draft", "slug":"staff-draft", "property_title":"Staff draft",
        "bank_name":"Fixture Bank", "village_or_locality":"Chennai", "district":"Chennai",
        "state":"Tamil Nadu", "auction_date":"2027-01-01T10:30:00+05:30",
        "reserve_price_inr":100000, "emd_amount_inr":10000,
        "source_listing_url":"https://example.invalid/listing",
        "source_pdf_url":"https://example.invalid/notice.pdf",
        "asset_fingerprint":"staff-fixture-asset", "auction_event_hash":"staff-fixture-event"
    }';
BEGIN
    INSERT INTO public.auction_import_jobs (source, requested_by, input_mode, zenscrape_template_id)
    VALUES ('Fixture Bank', actor, 'structured', 6) RETURNING id INTO job_id;
    SELECT j.lease_until INTO lease FROM public.claim_auction_import('Fixture Bank') AS j WHERE j.id = job_id;
    IF lease IS NULL OR public.renew_auction_import_lease(job_id, lease) IS NULL THEN
        RAISE EXCEPTION 'Could not claim and renew import lease';
    END IF;

    INSERT INTO public.auction_import_candidates (import_id, source, external_ref, fields)
    VALUES (job_id, 'Fixture Bank', 'notice-1', submitted) RETURNING id INTO candidate_id;
    IF (public.confirm_auction_import_candidate(candidate_id, submitted, NULL, actor)->>'created')::BOOLEAN
        IS DISTINCT FROM true
    THEN
        RAISE EXCEPTION 'Could not confirm a candidate';
    END IF;
    IF (public.confirm_auction_import_candidate(candidate_id, submitted, NULL, actor)->>'created')::BOOLEAN
        IS DISTINCT FROM false
    THEN
        RAISE EXCEPTION 'Confirming a candidate twice changed its result';
    END IF;
    IF public.publish_staff_property('staff-draft') THEN
        RAISE EXCEPTION 'Unreviewed candidate was published';
    END IF;

    PERFORM public.record_staff_review('staff-draft', 'acquisition', 'completed', '', NULL, actor, 0);
    PERFORM public.record_staff_review('staff-draft', 'verification', 'completed', '', NULL, actor, 0);
    PERFORM public.correct_staff_property('staff-draft', 0, '{"reserve_price_inr":110000}', 'Corrected from source', NULL, actor);
    PERFORM public.record_staff_review('staff-draft', 'legal', 'completed', '', NULL, actor, 1);
    IF public.publish_staff_property('staff-draft') THEN
        RAISE EXCEPTION 'Corrected candidate bypassed re-verification';
    END IF;
    PERFORM public.record_staff_review('staff-draft', 'verification', 'completed', '', NULL, actor, 1);
    IF public.publish_staff_property('staff-draft') IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Reviewed candidate failed to publish';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.property_audit_logs WHERE property_id = 'staff-draft' AND action = 'PUBLISH'
    ) THEN
        RAISE EXCEPTION 'Staff publication was not recorded';
    END IF;

    INSERT INTO public.auction_properties (
        id, slug, bank_name, village_or_locality, reserve_price_inr, emd_amount_inr,
        asset_fingerprint, auction_event_hash, publication_status
    ) VALUES (
        'legacy-admin-draft', 'legacy-admin-draft', 'Fixture Bank', 'Chennai', 100000, 10000,
        'legacy-admin-asset', 'legacy-admin-event', 'PENDING_ADMIN_APPROVAL'
    );
    UPDATE public.auction_properties SET publication_status = 'PUBLISHED' WHERE id = 'legacy-admin-draft';
END;
$$;

RESET ROLE;
