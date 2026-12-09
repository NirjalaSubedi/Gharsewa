ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS service_address TEXT;
