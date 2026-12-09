CREATE SEQUENCE IF NOT EXISTS public.booking_reference_number_seq
  AS BIGINT
  START WITH 467856
  INCREMENT BY 1
  MINVALUE 467856
  MAXVALUE 1679615
  NO CYCLE;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS booking_reference_number BIGINT;

WITH unassigned_bookings AS (
  SELECT
    id,
    nextval('public.booking_reference_number_seq') AS reference_number
  FROM public.bookings
  WHERE booking_reference_number IS NULL
  ORDER BY created_at, id
)
UPDATE public.bookings AS booking
SET booking_reference_number = unassigned_bookings.reference_number
FROM unassigned_bookings
WHERE booking.id = unassigned_bookings.id;

ALTER TABLE public.bookings
  ALTER COLUMN booking_reference_number
  SET DEFAULT nextval('public.booking_reference_number_seq'),
  ALTER COLUMN booking_reference_number SET NOT NULL;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.bookings'::regclass
      AND conname = 'bookings_reference_number_range_check'
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_reference_number_range_check
      CHECK (booking_reference_number BETWEEN 467856 AND 1679615);
  END IF;
END
$migration$;

CREATE UNIQUE INDEX IF NOT EXISTS bookings_reference_number_uidx
  ON public.bookings (booking_reference_number);
