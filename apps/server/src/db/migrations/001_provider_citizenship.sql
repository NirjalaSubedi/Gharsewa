DO $migration$
DECLARE
  user_id_type TEXT;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
  INTO STRICT user_id_type
  FROM pg_attribute AS a
  WHERE a.attrelid = 'public.users'::regclass
    AND a.attname = 'id'
    AND NOT a.attisdropped;

  EXECUTE format(
    $create$
      CREATE TABLE IF NOT EXISTS public.provider_citizenship (
        id BIGSERIAL PRIMARY KEY,
        user_id %s NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
        citizenship_front_url TEXT,
        citizenship_back_url TEXT,
        verification_status TEXT NOT NULL DEFAULT 'pending',
        rejection_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    $create$,
    user_id_type
  );
END
$migration$;

ALTER TABLE public.provider_citizenship
  ALTER COLUMN citizenship_back_url DROP NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'users'
      AND column_name = 'citizenship_photo_url'
  ) THEN
    EXECUTE $migration$
      INSERT INTO public.provider_citizenship (
        user_id,
        citizenship_front_url,
        verification_status,
        rejection_reason
      )
      SELECT
        id,
        to_jsonb(users)->>'citizenship_photo_url',
        COALESCE(NULLIF(to_jsonb(users)->>'verification_status', ''), 'pending'),
        NULLIF(to_jsonb(users)->>'rejection_reason', '')
      FROM public.users
      WHERE role = 'provider'
        AND to_jsonb(users)->>'citizenship_photo_url' IS NOT NULL
      ON CONFLICT (user_id) DO NOTHING
    $migration$;

    ALTER TABLE public.users DROP COLUMN citizenship_photo_url;
  END IF;

  ALTER TABLE public.users DROP COLUMN IF EXISTS verification_status;
  ALTER TABLE public.users DROP COLUMN IF EXISTS rejection_reason;
  ALTER TABLE public.users DROP COLUMN IF EXISTS verified_by_admin_id;
  ALTER TABLE public.users DROP COLUMN IF EXISTS verified_at;
END
$$;
