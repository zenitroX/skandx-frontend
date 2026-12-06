ALTER TYPE public.admin_role_type ADD VALUE IF NOT EXISTS 'STAFF';

ALTER TABLE public.admin_users
    ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.staff_account_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id TEXT NOT NULL REFERENCES public.admin_users(id),
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('INVITE', 'UPDATE_ACCESS')),
    changes JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.staff_account_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_account_audit FROM anon, authenticated;
GRANT SELECT, INSERT ON public.staff_account_audit TO service_role;

CREATE OR REPLACE FUNCTION public.log_staff_account_change()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    actor TEXT := NULLIF(current_setting('request.headers', true), '')::JSONB ->> 'x-skandx-actor';
BEGIN
    IF actor IS NULL THEN RETURN NEW; END IF;
    IF TG_OP = 'INSERT' AND NEW.auth_user_id IS NOT NULL THEN
        INSERT INTO staff_account_audit (account_id, actor_email, action, changes)
        VALUES (NEW.id, actor, 'INVITE', jsonb_build_object('role', NEW.role));
    ELSIF TG_OP = 'UPDATE' AND (NEW.role, NEW.is_active) IS DISTINCT FROM (OLD.role, OLD.is_active) THEN
        INSERT INTO staff_account_audit (account_id, actor_email, action, changes)
        VALUES (NEW.id, actor, 'UPDATE_ACCESS', jsonb_build_object(
            'previous_role', OLD.role, 'role', NEW.role,
            'previous_active', OLD.is_active, 'active', NEW.is_active));
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS log_staff_account_change ON public.admin_users;
CREATE TRIGGER log_staff_account_change
AFTER INSERT OR UPDATE OF role, is_active ON public.admin_users
FOR EACH ROW EXECUTE FUNCTION public.log_staff_account_change();
