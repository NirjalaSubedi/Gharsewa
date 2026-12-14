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
      CREATE TABLE IF NOT EXISTS public.provider_reports (
        id SERIAL PRIMARY KEY,
        reporter_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        provider_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        reason TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (reporter_id <> provider_id)
      )
    $create$,
    user_id_type,
    user_id_type
  );
END
$migration$;

CREATE INDEX IF NOT EXISTS provider_reports_created_at_idx
  ON public.provider_reports (created_at DESC);
