-- Persistent login remains active until the user explicitly logs out or revokes the device.
-- Active refresh tokens do not expire by inactivity; revoked sessions remain unchanged.
ALTER TABLE public.user_sessions
  ALTER COLUMN expires_at SET DEFAULT 'infinity'::timestamptz;
UPDATE public.user_sessions
SET expires_at = 'infinity'::timestamptz
WHERE revoked_at IS NULL;
