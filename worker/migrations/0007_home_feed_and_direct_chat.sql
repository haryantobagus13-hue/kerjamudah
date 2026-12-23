-- KerjaMudah Beranda final: feed posts and user-to-user conversations.
-- Additive migration only. Existing jobs, services, orders, messages and QA data remain intact.

CREATE TABLE IF NOT EXISTS public.feed_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  post_type text NOT NULL CHECK (post_type IN ('job', 'service', 'skill')),
  category text CHECK (category IN ('offline', 'online')),
  city text,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 8000),
  wage_amount_idr bigint,
  wage_negotiable boolean NOT NULL DEFAULT false,
  skill_name text,
  media_url text,
  media_type text CHECK (media_type IN ('image', 'video')),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT feed_posts_city_required CHECK (
    (post_type = 'skill') OR (city IS NOT NULL AND char_length(btrim(city)) BETWEEN 1 AND 100)
  ),
  CONSTRAINT feed_posts_category_required CHECK (
    (post_type = 'skill' AND category IS NULL) OR
    (post_type IN ('job', 'service') AND category IS NOT NULL AND category IN ('offline', 'online'))
  ),
  CONSTRAINT feed_posts_wage_rules CHECK (
    (post_type IN ('job', 'service') AND
      ((wage_negotiable = true AND wage_amount_idr IS NULL) OR
       (wage_negotiable = false AND wage_amount_idr IS NOT NULL AND wage_amount_idr >= 0)))
    OR
    (post_type = 'skill' AND wage_amount_idr IS NULL AND wage_negotiable = false)
  ),
  CONSTRAINT feed_posts_skill_required CHECK (
    (post_type = 'skill' AND skill_name IS NOT NULL AND char_length(btrim(skill_name)) BETWEEN 1 AND 100)
    OR
    (post_type <> 'skill' AND skill_name IS NULL)
  ),
  CONSTRAINT feed_posts_media_pair CHECK (
    (media_url IS NULL AND media_type IS NULL) OR
    (media_url IS NOT NULL AND media_type IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS feed_posts_published_created_idx
  ON public.feed_posts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS feed_posts_city_category_idx
  ON public.feed_posts(city, category, created_at DESC)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS feed_posts_owner_created_idx
  ON public.feed_posts(owner_id, created_at DESC);

-- A direct conversation is shared by exactly two distinct users.
CREATE TABLE IF NOT EXISTS public.direct_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_high_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT direct_conversations_distinct_users CHECK (user_low_id < user_high_id),
  CONSTRAINT direct_conversations_pair_unique UNIQUE (user_low_id, user_high_id)
);

CREATE TABLE IF NOT EXISTS public.direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.direct_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);

CREATE INDEX IF NOT EXISTS direct_messages_conversation_created_idx
  ON public.direct_messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS direct_messages_sender_created_idx
  ON public.direct_messages(sender_id, created_at DESC);

-- Separate post alerts so the existing order/application notification contract is untouched.
CREATE TABLE IF NOT EXISTS public.post_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.feed_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT post_notifications_user_post_unique UNIQUE (user_id, post_id)
);
CREATE INDEX IF NOT EXISTS post_notifications_user_created_idx
  ON public.post_notifications(user_id, created_at DESC);
