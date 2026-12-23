-- Public profile controls and private CV metadata for KerjaMudah.
-- Additive only; no existing user or QA data is removed.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS public_bio boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS public_skills boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS public_experience boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS public_education boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS public_posts boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cv_storage_key text;

CREATE INDEX IF NOT EXISTS user_profiles_public_search_idx
  ON public.user_profiles (user_id)
  WHERE public_bio = true OR public_skills = true;
