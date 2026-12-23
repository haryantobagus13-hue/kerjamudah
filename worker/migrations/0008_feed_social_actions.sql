-- Add social actions for the final Beranda feed. Additive and isolated to TEST first.
CREATE TABLE IF NOT EXISTS public.feed_post_likes (
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(post_id,user_id)
);
CREATE INDEX IF NOT EXISTS feed_post_likes_user_idx ON public.feed_post_likes(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS public.feed_post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK(char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS feed_post_comments_post_created_idx ON public.feed_post_comments(post_id,created_at ASC);
GRANT SELECT,INSERT,DELETE ON public.feed_post_likes TO kerjamudah_worker_test;
GRANT SELECT,INSERT ON public.feed_post_comments TO kerjamudah_worker_test;
