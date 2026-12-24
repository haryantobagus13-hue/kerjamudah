-- Bind email/password Firebase identities to KerjaMudah accounts.
-- Additive only: existing users and sessions remain unchanged.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS firebase_uid text;

CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_unique_idx
  ON public.users(firebase_uid)
  WHERE firebase_uid IS NOT NULL;
