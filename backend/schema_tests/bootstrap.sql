-- Supabase roles for the disposable PostgreSQL service.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
