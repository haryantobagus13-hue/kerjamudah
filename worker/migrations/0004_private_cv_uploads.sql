-- Add private object-storage reference for uploaded applicant CV PDFs.
-- This migration has been applied only to the isolated KerjaMudah test branch.
ALTER TABLE public.job_applications
  ADD COLUMN IF NOT EXISTS cv_storage_key TEXT;
