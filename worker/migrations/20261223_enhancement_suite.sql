-- KerjaMudah enhancement suite: collections, notification controls, chat utilities,
-- device session controls, post analytics, moderation actions and recommendations.
-- Additive only. Never removes or rewrites existing QA data.
CREATE TABLE IF NOT EXISTS public.saved_post_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, name)
);
ALTER TABLE public.saved_feed_posts
  ADD COLUMN IF NOT EXISTS collection_id uuid REFERENCES public.saved_post_collections(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS saved_post_collections_user_updated_idx
  ON public.saved_post_collections(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS saved_feed_posts_collection_idx
  ON public.saved_feed_posts(collection_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  likes boolean NOT NULL DEFAULT true,
  comments boolean NOT NULL DEFAULT true,
  messages boolean NOT NULL DEFAULT true,
  friend_requests boolean NOT NULL DEFAULT true,
  follows boolean NOT NULL DEFAULT true,
  system_updates boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_sessions
  ADD COLUMN IF NOT EXISTS device_label text,
  ADD COLUMN IF NOT EXISTS user_agent text,
  ADD COLUMN IF NOT EXISTS ip_hash text;
CREATE INDEX IF NOT EXISTS user_sessions_user_last_used_idx
  ON public.user_sessions(user_id, last_used_at DESC);

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS reply_to_message_id uuid REFERENCES public.direct_messages(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS public.direct_message_user_state (
  message_id uuid NOT NULL REFERENCES public.direct_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  pinned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(message_id, user_id)
);
CREATE INDEX IF NOT EXISTS direct_message_user_state_user_idx
  ON public.direct_message_user_state(user_id, pinned_at DESC);

CREATE TABLE IF NOT EXISTS public.feed_post_views (
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  view_date date NOT NULL DEFAULT CURRENT_DATE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(post_id, viewer_id, view_date)
);
CREATE INDEX IF NOT EXISTS feed_post_views_post_date_idx
  ON public.feed_post_views(post_id, view_date DESC);

CREATE TABLE IF NOT EXISTS public.admin_user_warnings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  admin_id uuid NOT NULL REFERENCES public.users(id),
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_user_warnings_user_created_idx
  ON public.admin_user_warnings(user_id, created_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'kerjamudah_worker_test') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_post_collections TO kerjamudah_worker_test';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON public.saved_feed_posts TO kerjamudah_worker_test';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON public.user_notification_preferences TO kerjamudah_worker_test';
    EXECUTE 'GRANT SELECT, UPDATE ON public.user_sessions TO kerjamudah_worker_test';
    EXECUTE 'GRANT SELECT, INSERT, DELETE ON public.direct_message_user_state TO kerjamudah_worker_test';
    EXECUTE 'GRANT SELECT, INSERT ON public.feed_post_views TO kerjamudah_worker_test';
    EXECUTE 'GRANT SELECT, INSERT ON public.admin_user_warnings TO kerjamudah_worker_test';
    EXECUTE 'GRANT UPDATE ON public.feed_posts TO kerjamudah_worker_test';
  END IF;
END $$;
