-- Minimal Auth schema used by the DDL. Supabase Auth itself is tested in staging.
CREATE SCHEMA auth;
CREATE TABLE auth.users (id UUID PRIMARY KEY);
CREATE FUNCTION auth.role() RETURNS TEXT LANGUAGE sql STABLE AS $$
    SELECT current_user::TEXT;
$$;
CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$
    SELECT NULL::UUID;
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
