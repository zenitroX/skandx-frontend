-- The Staff Accounts endpoint uses the service role through the Supabase Data API.
GRANT SELECT, INSERT, UPDATE ON public.admin_users TO service_role;
