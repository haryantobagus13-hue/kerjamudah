-- Additive device-token storage for Firebase Cloud Messaging.
-- Existing accounts and QA data are preserved.
CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text NOT NULL DEFAULT 'android' CHECK (platform IN ('android')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_push_tokens_user_idx
  ON public.user_push_tokens(user_id, last_seen_at DESC);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kerjamudah_worker_test') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_push_tokens TO kerjamudah_worker_test';
  END IF;
END $$;
