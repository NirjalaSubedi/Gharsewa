ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS service_price_npr INTEGER;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_service_price_npr_check'
      AND conrelid = 'public.users'::regclass
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_service_price_npr_check
      CHECK (
        service_price_npr IS NULL
        OR service_price_npr BETWEEN 1 AND 10000000
      );
  END IF;
END
$migration$;
