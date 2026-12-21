-- KerjaMudah: single-account profile foundation (additive, preserves existing records)
BEGIN;

-- Every normal account can use all four activities. Admin remains a separate security role.
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE public.users SET role = 'member' WHERE role IN ('customer', 'provider');
ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role IN ('member', 'customer', 'provider', 'admin'));

-- A simple, optional profile: users can complete it gradually.
CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  bio text,
  city text,
  province text,
  education_level text,
  education_detail text,
  skills text[] NOT NULL DEFAULT ARRAY[]::text[],
  experience_summary text,
  avatar_url text,
  preferred_language text NOT NULL DEFAULT 'id',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_education_level_check CHECK (
    education_level IS NULL OR education_level IN (
      'Tidak sekolah', 'SD / Sederajat', 'SMP / Sederajat',
      'SMA / Sederajat', 'SMK / Sederajat', 'Paket A', 'Paket B',
      'Paket C', 'Diploma (D1/D2/D3)', 'Sarjana (S1)',
      'Magister (S2)', 'Doktor (S3)', 'Lainnya'
    )
  ),
  CONSTRAINT user_profiles_preferred_language_check CHECK (preferred_language IN ('id', 'en'))
);

CREATE INDEX IF NOT EXISTS user_profiles_city_idx ON public.user_profiles (city);
INSERT INTO public.user_profiles (user_id)
SELECT id FROM public.users
ON CONFLICT (user_id) DO NOTHING;

COMMIT;