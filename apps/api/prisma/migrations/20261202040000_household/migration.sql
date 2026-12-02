BEGIN;

CREATE TABLE household (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL
);
INSERT INTO household (id, name) VALUES (1, 'DALI');

CREATE TABLE household_members (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  age_group TEXT NOT NULL,
  portion_equivalent NUMERIC(6,2) NOT NULL CHECK (portion_equivalent >= 0 AND portion_equivalent <> 'NaN'::numeric),
  meal_participation TEXT[] NOT NULL,
  dietary_constraints TEXT[] NOT NULL,
  dietary_preferences TEXT[] NOT NULL,
  account_id UUID REFERENCES users(id)
);
CREATE UNIQUE INDEX household_members_account_id_key ON household_members(account_id);

CREATE TABLE household_attendance (
  date DATE NOT NULL,
  meal TEXT NOT NULL CHECK (meal ~ '^[a-z][a-z0-9_-]{0,31}$'),
  PRIMARY KEY (date, meal)
);
CREATE TABLE household_attendance_members (
  date DATE NOT NULL,
  meal TEXT NOT NULL,
  member_id UUID NOT NULL REFERENCES household_members(id),
  PRIMARY KEY (date, meal, member_id),
  FOREIGN KEY (date, meal) REFERENCES household_attendance(date, meal)
);
CREATE TABLE household_attendance_guests (
  date DATE NOT NULL,
  meal TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  name TEXT NOT NULL,
  portion_equivalent NUMERIC(6,2) NOT NULL CHECK (portion_equivalent >= 0 AND portion_equivalent <> 'NaN'::numeric),
  PRIMARY KEY (date, meal, position),
  FOREIGN KEY (date, meal) REFERENCES household_attendance(date, meal)
);

-- Keep direct account writes restricted to the database owner. The API
-- authorizes callers and audits these narrow operations in the same transaction.
CREATE FUNCTION public.dali_create_account(
  account_id uuid, account_email text, account_password_hash text, account_role text, account_locale text
) RETURNS TABLE (id uuid, email text, role text, locale text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$
  INSERT INTO public.users (id,email,password_hash,role,locale)
  VALUES (account_id,account_email,account_password_hash,account_role,account_locale)
  RETURNING users.id,users.email,users.role,users.locale
$$;

CREATE FUNCTION public.dali_update_account(
  account_id uuid, next_email text, next_password_hash text, next_role text, next_locale text
) RETURNS TABLE (id uuid, email text, role text, locale text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
  previous public.users%ROWTYPE;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('dali.household.write'), 0);
  SELECT u.* INTO previous FROM public.users u WHERE u.id=account_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF previous.role='ADMIN' AND next_role IS NOT NULL AND next_role<>'ADMIN'
    AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u.role='ADMIN' AND u.id<>account_id)
  THEN
    RAISE EXCEPTION 'At least one administrator is required' USING ERRCODE = 'DH001';
  END IF;

  RETURN QUERY UPDATE public.users u SET email=COALESCE(next_email,u.email),
    password_hash=COALESCE(next_password_hash,u.password_hash),
    role=COALESCE(next_role,u.role), locale=COALESCE(next_locale,u.locale)
  WHERE u.id=account_id RETURNING u.id,u.email,u.role,u.locale;

  IF (next_role IS NOT NULL AND next_role<>previous.role)
    OR (next_email IS NOT NULL AND next_email<>previous.email)
    OR next_password_hash IS NOT NULL THEN
    UPDATE public.auth_sessions SET revoked_at=now() WHERE user_id=account_id AND revoked_at IS NULL;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.dali_create_account(uuid,text,text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dali_update_account(uuid,text,text,text,text) FROM PUBLIC;

COMMIT;
