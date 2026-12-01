ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS name TEXT,
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT FALSE;

DO $migration$
DECLARE
  user_id_type TEXT;
  booking_id_type TEXT;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
  INTO STRICT user_id_type
  FROM pg_attribute AS a
  WHERE a.attrelid = 'public.users'::regclass
    AND a.attname = 'id'
    AND NOT a.attisdropped;

  EXECUTE format(
    $create$
      CREATE TABLE IF NOT EXISTS public.bookings (
        id SERIAL PRIMARY KEY,
        provider_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        customer_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL,
        service_address TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        scheduled_at TIMESTAMPTZ,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'accepted', 'in_progress', 'declined', 'completed')),
        accepted_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    $create$,
    user_id_type,
    user_id_type
  );

  ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS customer_phone TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

  SELECT format_type(a.atttypid, a.atttypmod)
  INTO STRICT booking_id_type
  FROM pg_attribute AS a
  WHERE a.attrelid = 'public.bookings'::regclass
    AND a.attname = 'id'
    AND NOT a.attisdropped;

  EXECUTE format(
    $create$
      CREATE TABLE IF NOT EXISTS public.booking_messages (
        id SERIAL PRIMARY KEY,
        booking_id %s NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
        sender_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    $create$,
    booking_id_type,
    user_id_type
  );

  EXECUTE format(
    $create$
      CREATE TABLE IF NOT EXISTS public.provider_reviews (
        id SERIAL PRIMARY KEY,
        booking_id %s NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
        provider_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        customer_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    $create$,
    booking_id_type,
    user_id_type,
    user_id_type
  );

  EXECUTE format(
    $create$
      CREATE TABLE IF NOT EXISTS public.booking_conversation_hides (
        booking_id %s NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
        user_id %s NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
        hidden_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (booking_id, user_id)
      )
    $create$,
    booking_id_type,
    user_id_type
  );
END
$migration$;

CREATE INDEX IF NOT EXISTS bookings_provider_status_created_idx
  ON public.bookings (provider_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_completed_chat_cleanup_idx
  ON public.bookings (completed_at)
  WHERE status = 'completed';
DO $migration$
DECLARE
  customer_column TEXT;
BEGIN
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'bookings'
        AND column_name = 'customer_id'
    ) THEN 'customer_id'
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'bookings'
        AND column_name = 'taker_id'
    ) THEN 'taker_id'
    ELSE NULL
  END INTO customer_column;

  IF customer_column IS NULL THEN
    RAISE EXCEPTION 'No customer column found in public.bookings';
  END IF;

  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS bookings_customer_created_idx ON public.bookings (%I, created_at DESC)',
    customer_column
  );
END
$migration$;
CREATE INDEX IF NOT EXISTS booking_messages_booking_created_idx
  ON public.booking_messages (booking_id, created_at);
CREATE INDEX IF NOT EXISTS provider_reviews_provider_created_idx
  ON public.provider_reviews (provider_id, created_at DESC);
