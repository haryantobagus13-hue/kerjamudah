-- Privacy-safe public profile defaults and private CV metadata.
-- Existing profile content and QA records are retained; only visibility preferences are made private.
ALTER TABLE public.user_profiles
  ALTER COLUMN public_bio SET DEFAULT false,
  ALTER COLUMN public_skills SET DEFAULT false,
  ALTER COLUMN public_experience SET DEFAULT false,
  ALTER COLUMN public_education SET DEFAULT false,
  ALTER COLUMN public_posts SET DEFAULT false,
  ADD COLUMN IF NOT EXISTS cv_storage_key text;

UPDATE public.user_profiles
SET public_bio=false,
    public_skills=false,
    public_experience=false,
    public_education=false,
    public_posts=false
WHERE public_bio=true OR public_skills=true OR public_experience=true OR public_education=true OR public_posts=true;
