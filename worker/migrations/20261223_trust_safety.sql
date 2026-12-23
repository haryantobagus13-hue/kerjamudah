-- Trust & safety controls for the social network. Additive only; existing user and QA data are preserved.
CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_blocks_pkey PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON public.user_blocks(blocked_id, blocker_id);

CREATE TABLE IF NOT EXISTS public.user_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reported_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN ('spam','scam','harassment','fake_account','inappropriate','other')),
  details text NOT NULL DEFAULT '',
  reference_url text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_reports_not_self CHECK (reporter_id <> reported_user_id)
);
CREATE INDEX IF NOT EXISTS user_reports_status_created_idx ON public.user_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS user_reports_reporter_created_idx ON public.user_reports(reporter_id, created_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kerjamudah_worker_test') THEN
    EXECUTE 'GRANT SELECT, INSERT, DELETE ON public.user_blocks TO kerjamudah_worker_test';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON public.user_reports TO kerjamudah_worker_test';
  END IF;
END $$;
