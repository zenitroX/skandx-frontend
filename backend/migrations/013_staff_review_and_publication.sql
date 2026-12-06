-- Existing upstream properties start with no staff reviews and retain their publication path.

ALTER TABLE public.auction_properties
    ADD COLUMN IF NOT EXISTS staff_reviews JSONB NOT NULL DEFAULT '{}'::JSONB;

GRANT SELECT, INSERT, UPDATE ON public.auction_properties TO service_role;
GRANT SELECT, INSERT ON public.property_audit_logs TO service_role;

CREATE OR REPLACE FUNCTION public.check_scraper_publication()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    staff_managed BOOLEAN;
BEGIN
    IF NEW.publication_status IS DISTINCT FROM 'PUBLISHED' THEN
        RETURN NEW;
    END IF;

    staff_managed := NEW.scraper_import_id IS NOT NULL
        OR NEW.source_portal IS NOT DISTINCT FROM 'Manual staff entry'
        OR NEW.staff_reviews <> '{}'::JSONB;

    IF staff_managed AND (
        NEW.staff_reviews #>> '{acquisition,decision}' IS DISTINCT FROM 'completed'
        OR NEW.staff_reviews #>> '{verification,decision}' IS DISTINCT FROM 'completed'
        OR NEW.staff_reviews #>> '{legal,decision}' IS DISTINCT FROM 'completed'
    ) THEN
        RAISE EXCEPTION 'Staff-managed auctions require acquisition, verification, and legal review';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_auction_publication()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    actor_email TEXT;
BEGIN
    IF NEW.publication_status = 'PUBLISHED' AND
       (TG_OP = 'INSERT' OR OLD.publication_status IS DISTINCT FROM 'PUBLISHED') THEN
        actor_email := NULLIF(current_setting('request.headers', true), '')::JSONB ->> 'x-skandx-actor';
        INSERT INTO property_audit_logs (property_id, admin_email, action, changes)
        VALUES (NEW.id, COALESCE(actor_email, 'system'), 'PUBLISH',
            jsonb_build_object('publication_status', 'PUBLISHED'));
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_auction_publication ON public.auction_properties;
CREATE TRIGGER audit_auction_publication
AFTER INSERT OR UPDATE OF publication_status ON public.auction_properties
FOR EACH ROW EXECUTE FUNCTION public.audit_auction_publication();

DROP TRIGGER IF EXISTS check_scraper_publication ON public.auction_properties;
CREATE TRIGGER check_scraper_publication
BEFORE INSERT OR UPDATE OF publication_status ON public.auction_properties
FOR EACH ROW EXECUTE FUNCTION public.check_scraper_publication();

ALTER TABLE public.auction_properties
    ADD COLUMN IF NOT EXISTS staff_revision INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.reopen_staff_checks()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    reopened TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF OLD.scraper_import_id IS NULL AND OLD.source_portal IS DISTINCT FROM 'Manual staff entry'
       AND OLD.staff_reviews = '{}'::JSONB AND NEW.staff_revision = 0 THEN
        RETURN NEW;
    END IF;
    IF NEW.source_pdf_url IS DISTINCT FROM OLD.source_pdf_url
       OR NEW.bank_name IS DISTINCT FROM OLD.bank_name THEN
        reopened := ARRAY['acquisition', 'verification', 'legal'];
    ELSE
        IF NEW.reserve_price_inr IS DISTINCT FROM OLD.reserve_price_inr
           OR NEW.emd_amount_inr IS DISTINCT FROM OLD.emd_amount_inr
           OR NEW.auction_date IS DISTINCT FROM OLD.auction_date THEN
            reopened := ARRAY['verification'];
        END IF;
        IF NEW.property_title IS DISTINCT FROM OLD.property_title
           OR NEW.village_or_locality IS DISTINCT FROM OLD.village_or_locality
           OR NEW.district IS DISTINCT FROM OLD.district
           OR NEW.possession_type IS DISTINCT FROM OLD.possession_type THEN
            reopened := ARRAY['verification', 'legal'];
        END IF;
    END IF;
    IF cardinality(reopened) > 0 THEN
        NEW.staff_reviews := NEW.staff_reviews - reopened;
        NEW.staff_revision := OLD.staff_revision + 1;
        IF NEW.publication_status = 'PUBLISHED' THEN
            RAISE EXCEPTION 'Staff-managed auctions require acquisition, verification, and legal review after corrections';
        END IF;
    END IF;
    IF NEW.staff_revision > 0 AND NEW.publication_status = 'PUBLISHED'
       AND (NEW.staff_reviews #>> '{acquisition,decision}' IS DISTINCT FROM 'completed'
            OR NEW.staff_reviews #>> '{verification,decision}' IS DISTINCT FROM 'completed'
            OR NEW.staff_reviews #>> '{legal,decision}' IS DISTINCT FROM 'completed') THEN
        RAISE EXCEPTION 'Staff-managed auctions require acquisition, verification, and legal review after corrections';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reopen_staff_checks ON public.auction_properties;
CREATE TRIGGER reopen_staff_checks BEFORE UPDATE ON public.auction_properties
FOR EACH ROW EXECUTE FUNCTION public.reopen_staff_checks();

CREATE OR REPLACE FUNCTION public.correct_staff_property(
    property_id TEXT, expected_revision INTEGER, patch JSONB, reason TEXT, actor_id TEXT, actor_email TEXT
) RETURNS JSONB LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    previous auction_properties%ROWTYPE;
    saved auction_properties%ROWTYPE;
BEGIN
    SELECT * INTO previous FROM auction_properties AS p
    WHERE p.id = correct_staff_property.property_id
      AND p.publication_status = 'PENDING_ADMIN_APPROVAL'
      AND p.staff_revision = expected_revision
    FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;

    IF jsonb_typeof(patch) IS DISTINCT FROM 'object'
       OR patch - ARRAY['property_title', 'village_or_locality', 'reserve_price_inr', 'emd_amount_inr', 'source_pdf_url'] <> '{}'::JSONB
       OR length(btrim(coalesce(reason, ''))) NOT BETWEEN 1 AND 4000 THEN
        RAISE EXCEPTION 'Invalid staff correction';
    END IF;

    UPDATE auction_properties AS p SET
        property_title = coalesce(patch ->> 'property_title', p.property_title),
        village_or_locality = coalesce(patch ->> 'village_or_locality', p.village_or_locality),
        reserve_price_inr = coalesce((patch ->> 'reserve_price_inr')::NUMERIC, p.reserve_price_inr),
        emd_amount_inr = coalesce((patch ->> 'emd_amount_inr')::NUMERIC, p.emd_amount_inr),
        source_pdf_url = coalesce(patch ->> 'source_pdf_url', p.source_pdf_url),
        staff_revision = p.staff_revision + 1
    WHERE p.id = previous.id
    RETURNING * INTO saved;

    INSERT INTO property_audit_logs (property_id, admin_id, admin_email, action, changes)
    VALUES (saved.id, actor_id, actor_email, 'STAFF_CORRECTION',
        jsonb_build_object('reason', reason, 'fields', patch,
            'reopened', ARRAY(SELECT key FROM jsonb_object_keys(previous.staff_reviews) AS keys(key)
                              WHERE NOT (saved.staff_reviews ? key)),
            'revision', saved.staff_revision));
    RETURN jsonb_build_object('property_title', saved.property_title,
        'village_or_locality', saved.village_or_locality, 'reserve_price_inr', saved.reserve_price_inr,
        'emd_amount_inr', saved.emd_amount_inr, 'source_pdf_url', saved.source_pdf_url,
        'staff_reviews', saved.staff_reviews, 'staff_revision', saved.staff_revision);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.correct_staff_property(TEXT, INTEGER, JSONB, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.correct_staff_property(TEXT, INTEGER, JSONB, TEXT, TEXT, TEXT)
    TO service_role;

CREATE OR REPLACE FUNCTION public.record_staff_review(
    property_id TEXT, stage TEXT, decision TEXT, notes TEXT, actor_id TEXT, actor_email TEXT,
    expected_revision INTEGER
) RETURNS JSONB LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    review JSONB;
    reviews JSONB;
BEGIN
    IF stage NOT IN ('acquisition', 'verification', 'legal')
       OR decision NOT IN ('completed', 'needs_changes') THEN
        RAISE EXCEPTION 'Invalid review stage or decision';
    END IF;
    review := jsonb_build_object('decision', decision, 'notes', notes, 'by', actor_email, 'at', now());
    UPDATE auction_properties AS p
    SET staff_reviews = jsonb_set(p.staff_reviews, ARRAY[stage], review)
    WHERE p.id = record_staff_review.property_id AND p.publication_status = 'PENDING_ADMIN_APPROVAL'
      AND p.staff_revision = expected_revision
    RETURNING p.staff_reviews INTO reviews;
    IF NOT FOUND THEN RETURN NULL; END IF;
    INSERT INTO property_audit_logs (property_id, admin_id, admin_email, action, changes)
    VALUES (record_staff_review.property_id, actor_id, actor_email, 'STAFF_REVIEW',
        jsonb_build_object('stage', stage, 'review', review, 'revision', expected_revision));
    RETURN reviews;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_staff_review(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_staff_review(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER)
    TO service_role;

CREATE OR REPLACE FUNCTION public.publish_staff_property(property_id TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    UPDATE auction_properties AS p
    SET publication_status = 'PUBLISHED', review_status = 'PUBLISHED'
    WHERE p.id = publish_staff_property.property_id
      AND p.publication_status = 'PENDING_ADMIN_APPROVAL'
      AND p.staff_reviews #>> '{acquisition,decision}' = 'completed'
      AND p.staff_reviews #>> '{verification,decision}' = 'completed'
      AND p.staff_reviews #>> '{legal,decision}' = 'completed';
    RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.publish_staff_property(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_staff_property(TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.confirm_auction_import_candidate(
    candidate_id UUID, submitted JSONB, actor_id TEXT, actor_email TEXT
) RETURNS JSONB LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    candidate auction_import_candidates%ROWTYPE;
    property auction_properties%ROWTYPE;
    existing_id TEXT;
    created BOOLEAN;
BEGIN
    SELECT * INTO candidate FROM auction_import_candidates AS c WHERE c.id = candidate_id FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF candidate.confirmed_at IS NOT NULL THEN
        RETURN jsonb_build_object('id', candidate.property_id, 'created', false);
    END IF;

    property := jsonb_populate_record(NULL::auction_properties, submitted);
    INSERT INTO auction_properties (
        id, slug, property_title, bank_name, village_or_locality, district, state, patta_or_door_no,
        auction_date, reserve_price_inr, emd_amount_inr, source_pdf_url, source_listing_url,
        source_portal, asset_fingerprint, auction_event_hash, review_status, publication_status, scraper_import_id
    ) VALUES (
        property.id, property.slug, property.property_title, property.bank_name, property.village_or_locality,
        property.district, property.state, property.patta_or_door_no, property.auction_date,
        property.reserve_price_inr, property.emd_amount_inr, property.source_pdf_url, property.source_listing_url,
        candidate.source, property.asset_fingerprint, property.auction_event_hash,
        'PENDING_REVIEW', 'PENDING_ADMIN_APPROVAL', candidate.import_id
    ) ON CONFLICT (auction_event_hash) DO NOTHING
    RETURNING id INTO existing_id;
    created := FOUND;

    IF created THEN
        INSERT INTO property_audit_logs (property_id, admin_id, admin_email, action, changes)
        VALUES (existing_id, actor_id, actor_email, 'STRUCTURED_IMPORT_CONFIRMED',
            jsonb_build_object('candidate_id', candidate_id, 'external_ref', candidate.external_ref));
    ELSE
        SELECT p.id INTO STRICT existing_id FROM auction_properties AS p
        WHERE p.auction_event_hash = property.auction_event_hash;
    END IF;

    UPDATE auction_import_candidates SET property_id = existing_id, confirmed_at = now(),
        confirmed_by = actor_email WHERE id = candidate_id;
    RETURN jsonb_build_object('id', existing_id, 'created', created);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.confirm_auction_import_candidate(UUID, JSONB, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_auction_import_candidate(UUID, JSONB, TEXT, TEXT) TO service_role;
