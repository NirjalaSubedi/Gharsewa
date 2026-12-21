-- Add column to track first-time login
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS first_login_at TIMESTAMPTZ;

-- Add column to track if welcome email has been sent for first login
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS first_login_email_sent BOOLEAN DEFAULT FALSE;