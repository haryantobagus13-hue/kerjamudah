-- Security event history for account owners. No IP addresses or secrets are stored.
CREATE TABLE IF NOT EXISTS public.user_security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('login','session_revoked','other_sessions_revoked')),
  device_label text,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_security_events_user_created_idx
  ON public.user_security_events(user_id,created_at DESC);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='kerjamudah_worker_test') THEN
    EXECUTE 'GRANT SELECT,INSERT ON public.user_security_events TO kerjamudah_worker_test';
  END IF;
END $$;
