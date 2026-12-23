-- Explicit opt-in visibility for profile location.
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS public_city boolean NOT NULL DEFAULT false;
ALTER TABLE public.user_profiles ALTER COLUMN public_city SET DEFAULT false;
UPDATE public.user_profiles SET public_city=false WHERE public_city=true;
