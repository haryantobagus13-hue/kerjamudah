-- KerjaMudah social-first redesign: additive schema migration.
-- Safe for existing rows: no account, post, or QA records are deleted.
ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_post_type_check;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_post_type_check
  CHECK (post_type = ANY (ARRAY['job'::text,'service'::text,'skill'::text,'info'::text]));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_city_required;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_city_required
  CHECK ((post_type = ANY (ARRAY['skill'::text,'info'::text])) OR
    ((city IS NOT NULL) AND (char_length(btrim(city)) BETWEEN 1 AND 100)));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_category_required;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_category_required
  CHECK (((post_type = ANY (ARRAY['skill'::text,'info'::text])) AND category IS NULL) OR
    ((post_type = ANY (ARRAY['job'::text,'service'::text])) AND category IS NOT NULL AND
     category = ANY (ARRAY['offline'::text,'online'::text])));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_wage_rules;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_wage_rules
  CHECK (((post_type = ANY (ARRAY['job'::text,'service'::text])) AND
    ((wage_negotiable AND wage_amount_idr IS NULL) OR
     ((NOT wage_negotiable) AND wage_amount_idr IS NOT NULL AND wage_amount_idr >= 0))) OR
    ((post_type = ANY (ARRAY['skill'::text,'info'::text])) AND
     wage_amount_idr IS NULL AND NOT wage_negotiable));

ALTER TABLE public.feed_posts DROP CONSTRAINT IF EXISTS feed_posts_skill_required;
ALTER TABLE public.feed_posts ADD CONSTRAINT feed_posts_skill_required
  CHECK ((post_type = 'skill'::text AND skill_name IS NOT NULL AND
          char_length(btrim(skill_name)) BETWEEN 1 AND 100) OR
         (post_type <> 'skill'::text AND skill_name IS NULL));

CREATE TABLE IF NOT EXISTS public.user_follows (
  follower_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  followed_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_follows_pkey PRIMARY KEY (follower_id, followed_id),
  CONSTRAINT user_follows_not_self CHECK (follower_id <> followed_id)
);
CREATE INDEX IF NOT EXISTS user_follows_followed_idx
  ON public.user_follows(followed_id, created_at DESC);
CREATE INDEX IF NOT EXISTS user_follows_follower_idx
  ON public.user_follows(follower_id, created_at DESC);
