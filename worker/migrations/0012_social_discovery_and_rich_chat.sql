-- KerjaMudah social discovery and rich direct chat.
-- Additive migration only; preserves all existing QA rows and conversations.

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS username text;

UPDATE public.users
SET username = regexp_replace(lower(coalesce(nullif(full_name,''),'pengguna')), '[^a-z0-9]+', '-', 'g')
              || '-' || substr(id::text,1,6)
WHERE username IS NULL OR btrim(username)='';

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_unique
  ON public.users (lower(username));

CREATE OR REPLACE FUNCTION public.kerjamudah_assign_username()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.username IS NULL OR btrim(NEW.username) = '' THEN
    NEW.username := regexp_replace(lower(coalesce(nullif(NEW.full_name,''),'pengguna')), '[^a-z0-9]+', '-', 'g')
                    || '-' || substr(NEW.id::text,1,6);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_assign_username ON public.users;
CREATE TRIGGER users_assign_username
BEFORE INSERT ON public.users
FOR EACH ROW EXECUTE FUNCTION public.kerjamudah_assign_username();

CREATE TABLE IF NOT EXISTS public.user_search_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  query text NOT NULL CHECK (char_length(btrim(query)) BETWEEN 1 AND 80),
  searched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_search_history_user_time_idx
  ON public.user_search_history(user_id, searched_at DESC);

CREATE TABLE IF NOT EXISTS public.direct_conversation_user_state (
  conversation_id uuid NOT NULL REFERENCES public.direct_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  hidden_at timestamptz,
  PRIMARY KEY(conversation_id,user_id)
);
CREATE INDEX IF NOT EXISTS direct_conversation_user_state_user_idx
  ON public.direct_conversation_user_state(user_id, hidden_at);

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS message_type text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS media_key text,
  ADD COLUMN IF NOT EXISTS media_mime_type text,
  ADD COLUMN IF NOT EXISTS media_file_name text,
  ADD COLUMN IF NOT EXISTS location_latitude double precision,
  ADD COLUMN IF NOT EXISTS location_longitude double precision;

ALTER TABLE public.direct_messages DROP CONSTRAINT IF EXISTS direct_messages_body_check;
ALTER TABLE public.direct_messages ALTER COLUMN body DROP NOT NULL;
ALTER TABLE public.direct_messages
  ADD CONSTRAINT direct_messages_type_check
    CHECK (message_type IN ('text','image','video','file','location')),
  ADD CONSTRAINT direct_messages_content_check
    CHECK (
      (message_type='text' AND body IS NOT NULL AND char_length(btrim(body)) BETWEEN 1 AND 4000)
      OR (message_type IN ('image','video','file') AND media_key IS NOT NULL)
      OR (message_type='location' AND location_latitude BETWEEN -90 AND 90 AND location_longitude BETWEEN -180 AND 180)
    );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_search_history TO kerjamudah_worker_test;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.direct_conversation_user_state TO kerjamudah_worker_test;
GRANT SELECT, INSERT, UPDATE ON public.direct_messages TO kerjamudah_worker_test;
GRANT SELECT, INSERT, UPDATE ON public.direct_conversations TO kerjamudah_worker_test;
