INSERT INTO public.auction_properties (
    id, slug, bank_name, village_or_locality, reserve_price_inr, emd_amount_inr,
    auction_date, asset_fingerprint, auction_event_hash, review_status, publication_status
) VALUES (
    'legacy-live', 'legacy-live', 'Fixture Bank', 'Chennai', 100000, 10000,
    '2027-01-01T10:30:00+05:30', 'legacy-asset', 'legacy-event', 'PUBLISHED', 'PUBLISHED'
);

INSERT INTO public.scrape_runs (id, status, listings_scraped)
VALUES ('legacy-run', 'completed', 2);

-- This setting is used only to enable the upgrade assertions in this test database.
ALTER DATABASE upgrade SET skandx.schema_test_upgrade = 'true';
