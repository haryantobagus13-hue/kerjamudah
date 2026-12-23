-- Track per-user read state without fan-out inserting a notification row for every user per post.
CREATE TABLE IF NOT EXISTS public.post_notification_reads (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,post_id)
);
GRANT SELECT,INSERT,UPDATE ON public.post_notification_reads TO kerjamudah_worker_test;
