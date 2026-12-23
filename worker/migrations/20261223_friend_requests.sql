-- Facebook-style friend requests, separate from one-way follows.
-- Additive only: existing users, QA data and follow relationships remain intact.
CREATE TABLE IF NOT EXISTS public.friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_high_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requester_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT friend_requests_pair_unique UNIQUE(user_low_id,user_high_id),
  CONSTRAINT friend_requests_pair_order CHECK(user_low_id < user_high_id),
  CONSTRAINT friend_requests_direction CHECK(
    (requester_id=user_low_id AND recipient_id=user_high_id) OR
    (requester_id=user_high_id AND recipient_id=user_low_id)
  ),
  CONSTRAINT friend_requests_not_self CHECK(requester_id<>recipient_id)
);
CREATE INDEX IF NOT EXISTS friend_requests_recipient_pending_idx
  ON public.friend_requests(recipient_id,created_at DESC) WHERE status='pending';
CREATE INDEX IF NOT EXISTS friend_requests_requester_pending_idx
  ON public.friend_requests(requester_id,created_at DESC) WHERE status='pending';

CREATE TABLE IF NOT EXISTS public.user_friendships (
  user_low_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_high_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_friendships_pkey PRIMARY KEY(user_low_id,user_high_id),
  CONSTRAINT user_friendships_pair_order CHECK(user_low_id < user_high_id)
);
CREATE INDEX IF NOT EXISTS user_friendships_high_idx ON public.user_friendships(user_high_id,created_at DESC);
CREATE INDEX IF NOT EXISTS user_friendships_low_idx ON public.user_friendships(user_low_id,created_at DESC);

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK(type IN ('order_message','order_status','application_status','friend_request','friend_accepted'));

GRANT SELECT,INSERT,UPDATE,DELETE ON public.friend_requests TO kerjamudah_worker_test;
GRANT SELECT,INSERT,DELETE ON public.user_friendships TO kerjamudah_worker_test;
GRANT SELECT,INSERT ON public.notifications TO kerjamudah_worker_test;
