CREATE FUNCTION public.dali_claim_admin(admin_id uuid, admin_email text, admin_hash text, admin_locale text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  -- CLI and browser claims serialize even while the users table is empty.
  PERFORM pg_advisory_xact_lock(1145130057);
  IF EXISTS (SELECT 1 FROM public.users) THEN
    RETURN false;
  END IF;

  INSERT INTO public.users (id, email, password_hash, role, locale)
  VALUES (admin_id, admin_email, admin_hash, 'ADMIN', admin_locale);
  INSERT INTO public.audit_events (id, actor_id, action)
  VALUES (gen_random_uuid(), admin_id, 'admin.bootstrap');
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.dali_claim_admin(uuid, text, text, text) FROM PUBLIC;
