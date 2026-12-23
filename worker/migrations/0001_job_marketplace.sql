-- KerjaMudah job marketplace schema.
-- Applied only to the isolated Neon test branch during development.
-- Review and apply separately before any production database change.

CREATE TABLE IF NOT EXISTS public.job_categories (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.job_categories (name, slug, sort_order) VALUES
  ('Administrasi', 'administrasi', 10),
  ('Akuntansi & Keuangan', 'akuntansi-keuangan', 20),
  ('Customer Service', 'customer-service', 30),
  ('Desain & Kreatif', 'desain-kreatif', 40),
  ('IT & Teknologi', 'it-teknologi', 50),
  ('Logistik & Gudang', 'logistik-gudang', 60),
  ('Marketing & Penjualan', 'marketing-penjualan', 70),
  ('Pendidikan', 'pendidikan', 80),
  ('Produksi & Manufaktur', 'produksi-manufaktur', 90),
  ('Restoran & Perhotelan', 'restoran-perhotelan', 100),
  ('Transportasi', 'transportasi', 110),
  ('Lainnya', 'lainnya', 999)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  category_id BIGINT REFERENCES public.job_categories(id) ON DELETE SET NULL,
  custom_category TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  requirements TEXT,
  employment_type TEXT NOT NULL DEFAULT 'full_time'
    CHECK (employment_type IN ('full_time','part_time','contract','temporary','internship','freelance')),
  workplace_type TEXT NOT NULL DEFAULT 'onsite'
    CHECK (workplace_type IN ('onsite','hybrid','remote')),
  city TEXT,
  province TEXT,
  address TEXT,
  salary_min BIGINT CHECK (salary_min IS NULL OR salary_min >= 0),
  salary_max BIGINT CHECK (salary_max IS NULL OR salary_max >= 0),
  salary_period TEXT CHECK (salary_period IS NULL OR salary_period IN ('hour','day','week','month','year','negotiable')),
  education_level TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('draft','open','paused','closed','filled')),
  application_deadline DATE,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (salary_min IS NULL OR salary_max IS NULL OR salary_max >= salary_min),
  CHECK ((category_id IS NOT NULL) OR (custom_category IS NOT NULL AND length(trim(custom_category)) > 0))
);

CREATE TABLE IF NOT EXISTS public.job_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  cover_letter TEXT,
  cv_url TEXT,
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','reviewing','shortlisted','accepted','rejected','withdrawn')),
  employer_note TEXT,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (job_id, applicant_id)
);

CREATE INDEX IF NOT EXISTS jobs_status_published_idx ON public.jobs (status, published_at DESC);
CREATE INDEX IF NOT EXISTS jobs_category_status_idx ON public.jobs (category_id, status);
CREATE INDEX IF NOT EXISTS jobs_location_status_idx ON public.jobs (province, city, status);
CREATE INDEX IF NOT EXISTS jobs_employer_created_idx ON public.jobs (employer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS job_applications_applicant_idx ON public.job_applications (applicant_id, applied_at DESC);
CREATE INDEX IF NOT EXISTS job_applications_job_status_idx ON public.job_applications (job_id, status, applied_at DESC);
