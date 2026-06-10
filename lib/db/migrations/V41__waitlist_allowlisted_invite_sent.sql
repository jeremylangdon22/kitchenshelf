ALTER TABLE public.waitlist ADD COLUMN allowlisted_at TIMESTAMPTZ;
ALTER TABLE public.waitlist ADD COLUMN invite_sent_at TIMESTAMPTZ;
