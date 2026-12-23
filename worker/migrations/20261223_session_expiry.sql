-- Give refresh credentials a finite absolute lifetime. Existing sessions retain
-- a 30-day window from creation; revoked/history rows are kept for auditability.
ALTER TABLE public.user_sessions
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

UPDATE public.user_sessions
SET expires_at = created_at + interval '30 days'
WHERE expires_at IS NULL;

ALTER TABLE public.user_sessions
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '30 days');
ALTER TABLE public.user_sessions
  ALTER COLUMN expires_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS user_sessions_expiry_idx
  ON public.user_sessions (expires_at)
  WHERE revoked_at IS NULL;
