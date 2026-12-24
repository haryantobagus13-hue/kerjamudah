-- Add a persistent public profile cover image reference.
-- Existing profiles and media remain unchanged.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS cover_url text;
