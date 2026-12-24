-- Multi-photo galleries for social feed posts. Legacy single-media posts remain supported.
CREATE TABLE IF NOT EXISTS feed_post_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  media_key text NOT NULL UNIQUE,
  media_type text NOT NULL DEFAULT 'image' CHECK (media_type = 'image'),
  sort_order integer NOT NULL CHECK (sort_order BETWEEN 0 AND 9),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, sort_order)
);
CREATE INDEX IF NOT EXISTS feed_post_media_post_order_idx ON feed_post_media(post_id, sort_order);
