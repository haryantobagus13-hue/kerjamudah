-- Allow moderators to identify the exact post involved in a user report.
ALTER TABLE user_reports ADD COLUMN IF NOT EXISTS reported_post_id uuid REFERENCES feed_posts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS user_reports_post_idx ON user_reports(reported_post_id) WHERE reported_post_id IS NOT NULL;