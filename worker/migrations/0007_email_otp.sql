CREATE TABLE IF NOT EXISTS public.email_login_otps (
 email text PRIMARY KEY,
 code_hash text,
 expires_at timestamptz NOT NULL,
 resend_after timestamptz NOT NULL,
 window_started_at timestamptz NOT NULL,
 request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
 consumed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.email_otp_rate_limits (
 key_hash text PRIMARY KEY,
 window_started_at timestamptz NOT NULL,
 request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_login_otps_expiry_idx ON public.email_login_otps(expires_at);
CREATE INDEX IF NOT EXISTS email_otp_rate_limits_updated_idx ON public.email_otp_rate_limits(updated_at);
ALTER TABLE public.users ALTER COLUMN password_hash DROP NOT NULL;
