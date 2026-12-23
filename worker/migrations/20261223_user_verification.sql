-- Manual account verification for the isolated TEST environment.
-- Additive only: existing accounts and QA records are preserved.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_verified boolean NOT NULL DEFAULT false;
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

CREATE TABLE IF NOT EXISTS public.user_verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  verification_type text NOT NULL CHECK (verification_type IN ('personal','business')),
  legal_name text NOT NULL,
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  admin_note text NOT NULL DEFAULT '',
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_verification_requests_status_created_idx
  ON public.user_verification_requests(status,created_at DESC);
CREATE INDEX IF NOT EXISTS user_verification_requests_user_created_idx
  ON public.user_verification_requests(user_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS user_verification_requests_one_pending_idx
  ON public.user_verification_requests(user_id) WHERE status='pending';

GRANT SELECT,INSERT,UPDATE ON public.user_verification_requests TO kerjamudah_worker_test;
GRANT UPDATE(is_verified,verified_at) ON public.users TO kerjamudah_worker_test;

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('order_message','order_status','application_status','friend_request','friend_accepted','verification_status','post_like','post_comment','message'));
GRANT SELECT,INSERT ON public.notifications TO kerjamudah_worker_test;
