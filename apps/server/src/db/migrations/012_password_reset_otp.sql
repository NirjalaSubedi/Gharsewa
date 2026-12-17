ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_reset_otp TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password_reset_otp_expires_at TIMESTAMPTZ;
