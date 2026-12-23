-- Optional editable address text for Beranda offline/local posts.
ALTER TABLE public.feed_posts ADD COLUMN IF NOT EXISTS address text;
