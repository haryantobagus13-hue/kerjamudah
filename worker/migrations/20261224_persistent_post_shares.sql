-- Persistent per-account post sharing totals. One count per account per post.
CREATE TABLE IF NOT EXISTS public.feed_post_shares (
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(post_id,user_id)
);
CREATE INDEX IF NOT EXISTS feed_post_shares_user_idx
  ON public.feed_post_shares(user_id,created_at DESC);
GRANT SELECT,INSERT ON public.feed_post_shares TO kerjamudah_worker_test;
