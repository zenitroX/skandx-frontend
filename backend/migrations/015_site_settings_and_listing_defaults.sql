-- DDL Migration: 015_site_settings_and_listing_defaults.sql
-- 1. site_settings: business data the website shows (contact numbers, fee, filter
--    options, city list, process steps...) so it can be changed in Supabase
--    instead of being hardcoded across the frontend.
-- 2. auction_properties.possession_type no longer defaults to PHYSICAL: a notice
--    that doesn't state possession is UNKNOWN, never assumed physical.
--
-- Numbered 015 so it does not collide with 009-014 in the split skandx-backend repo.
-- Safe to re-run: seed rows use ON CONFLICT DO NOTHING, so edits made in Supabase are kept.

CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by TEXT
);

ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

-- Anyone (including the public website with the anon key) may read settings.
DROP POLICY IF EXISTS "Public Read Site Settings" ON site_settings;
CREATE POLICY "Public Read Site Settings" ON site_settings
    FOR SELECT USING (true);

-- Only the backend (service role) may change them.
DROP POLICY IF EXISTS "Service Role Write Site Settings" ON site_settings;
CREATE POLICY "Service Role Write Site Settings" ON site_settings
    FOR ALL USING (auth.role() = 'service_role') WITH CHECK (auth.role() = 'service_role');

CREATE OR REPLACE FUNCTION touch_site_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_site_settings_updated_at ON site_settings;
CREATE TRIGGER trg_site_settings_updated_at
    BEFORE UPDATE ON site_settings
    FOR EACH ROW EXECUTE FUNCTION touch_site_settings_updated_at();

INSERT INTO site_settings (key, value, description) VALUES
(
    'contact',
    '{
        "hotline_display": "1800 - 202 - SKANDX",
        "hotline_tel": "18002027526",
        "whatsapp_number": "919176011223",
        "whatsapp_message": "Hello SKANDX Advisory Desk, I would like assistance with an auction listing.",
        "support_email": "auctions@skandx.in",
        "office_address": "7th Floor, Tidel Park, Rajiv Gandhi Salai, Taramani, Chennai – 600113, Tamil Nadu"
    }'::jsonb,
    'Advisory desk phone, WhatsApp, email and office address shown across the site.'
),
(
    'service_fee_pct',
    '5'::jsonb,
    'Proposed service fee (percent of the winning bid) shown in the enquiry form.'
),
(
    'bidding_portals',
    '["e-Bikray", "IBAPI", "MSTC", "C1 India"]'::jsonb,
    'Official bank-empanelled e-auction portals named on the site.'
),
(
    'asset_groups',
    '[
        {"id": "residential", "label": "Residential", "categories": ["FLAT_APARTMENT", "HOUSE_VILLA"]},
        {"id": "commercial",  "label": "Commercial",  "categories": ["COMMERCIAL"]},
        {"id": "land",        "label": "Land / Plots", "categories": ["LAND_PLOT", "AGRICULTURAL"]},
        {"id": "industrial",  "label": "Industrial",  "categories": ["INDUSTRIAL"]}
    ]'::jsonb,
    'Property type filter groups, mapped to auction_properties.asset_category values.'
),
(
    'budget_ranges',
    '[
        {"id": "under-10l",  "label": "Under ₹10 L",   "min": 0,        "max": 1000000},
        {"id": "10l-25l",    "label": "₹10 L – ₹25 L", "min": 1000000,  "max": 2500000},
        {"id": "25l-50l",    "label": "₹25 L – ₹50 L", "min": 2500000,  "max": 5000000},
        {"id": "50l-1cr",    "label": "₹50 L – ₹1 Cr", "min": 5000000,  "max": 10000000},
        {"id": "1cr-3cr",    "label": "₹1 Cr – ₹3 Cr", "min": 10000000, "max": 30000000},
        {"id": "above-3cr",  "label": "Above ₹3 Cr",   "min": 30000000, "max": null}
    ]'::jsonb,
    'Reserve-price budget ranges used by home search, listings filter and buyer profile.'
),
(
    'preferred_cities',
    '["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tirunelveli", "Vellore",
      "Tiruvannamalai", "Erode", "Tiruppur", "Thanjavur", "Kanchipuram", "Chengalpattu", "Puducherry",
      "Bengaluru", "Hyderabad", "Mumbai", "Pune", "New Delhi", "Kolkata", "Kochi", "Thiruvananthapuram"]'::jsonb,
    'City suggestions for the buyer preferred-locations field (districts with listings are added automatically).'
),
(
    'process_steps',
    '[
        {"title": "Inquire", "desc": "Connect with our advisory desk for notice summary."},
        {"title": "Verify", "desc": "Review 8-point title, EC, and municipal due diligence."},
        {"title": "Inspect", "desc": "Schedule an accompanied site visit with ground staff."},
        {"title": "Bid on official portal", "desc": "Deposit EMD and bid on the bank''s official e-auction portal."}
    ]'::jsonb,
    'Buying steps shown on the property details page.'
),
(
    'assistance_options',
    '[
        {"value": "General Auction Guidance", "label": "General Auction Guidance", "paid": false},
        {"value": "Physical Property Inspection", "label": "Physical Property Inspection", "paid": true},
        {"value": "Document Review", "label": "Document Review Coordination", "paid": true},
        {"value": "Legal Coordination", "label": "Legal Consultation Coordination", "paid": true},
        {"value": "Auction Guidance", "label": "Auction Participation Guidance", "paid": true},
        {"value": "Complete Buyer Assistance", "label": "Complete Buyer Assistance", "paid": true}
    ]'::jsonb,
    'Help types in the enquiry form; paid ones require accepting the service fee.'
),
(
    'city_images',
    '{}'::jsonb,
    'Optional photo URL per city for "Explore by city", keyed by lowercase slug, e.g. {"chennai": "https://..."}. Cities without one use a generic photo.'
)
ON CONFLICT (key) DO NOTHING;

-- Possession must come from the notice, never be assumed.
ALTER TABLE auction_properties ALTER COLUMN possession_type SET DEFAULT 'UNKNOWN';
