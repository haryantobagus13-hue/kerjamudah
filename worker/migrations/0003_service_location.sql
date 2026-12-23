-- Add editable provider service address and optional GPS coordinates.
-- Apply only to the isolated TEST Neon branch during development.
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS latitude numeric(10,7),
  ADD COLUMN IF NOT EXISTS longitude numeric(10,7);

ALTER TABLE public.services
  DROP CONSTRAINT IF EXISTS services_coordinates_pair_check;
ALTER TABLE public.services
  ADD CONSTRAINT services_coordinates_pair_check
  CHECK ((latitude IS NULL AND longitude IS NULL) OR
         (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180));
