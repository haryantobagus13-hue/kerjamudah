-- Add a first-class follow notification type for the in-app preference center.
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('order_message','order_status','application_status','friend_request','friend_accepted','verification_status','post_like','post_comment','message','follow'));
GRANT SELECT,INSERT ON public.notifications TO kerjamudah_worker_test;
