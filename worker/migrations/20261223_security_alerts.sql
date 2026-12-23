-- Explicit in-app warning when a login appears from a new browser/device signature.
ALTER TABLE public.user_security_events DROP CONSTRAINT IF EXISTS user_security_events_event_type_check;
ALTER TABLE public.user_security_events ADD CONSTRAINT user_security_events_event_type_check
  CHECK (event_type IN ('login','new_device_login','session_revoked','other_sessions_revoked'));
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('order_message','order_status','application_status','friend_request','friend_accepted','verification_status','post_like','post_comment','message','follow','security_alert'));
GRANT SELECT,INSERT ON public.user_security_events TO kerjamudah_worker_test;
GRANT SELECT,INSERT ON public.notifications TO kerjamudah_worker_test;
