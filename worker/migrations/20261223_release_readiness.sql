-- KerjaMudah release-readiness additions: saved posts, drafts and account deletion requests.
-- Additive only. Apply to the isolated TEST branch; never run against production.
CREATE TABLE IF NOT EXISTS saved_feed_posts (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX IF NOT EXISTS saved_feed_posts_user_created_idx
  ON saved_feed_posts(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS feed_post_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_type text NOT NULL CHECK (post_type IN ('job','service','skill','info')),
  category text,
  city text,
  address text,
  body text NOT NULL DEFAULT '',
  wage_amount_idr bigint,
  wage_negotiable boolean NOT NULL DEFAULT false,
  skill_name text,
  media_key text,
  media_type text CHECK (media_type IS NULL OR media_type IN ('image','video')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS feed_post_drafts_owner_updated_idx
  ON feed_post_drafts(owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','cancelled','rejected','approved','processed')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  scheduled_for timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS account_deletion_one_pending_per_user
  ON account_deletion_requests(user_id) WHERE status IN ('pending','approved');
CREATE INDEX IF NOT EXISTS account_deletion_status_schedule_idx
  ON account_deletion_requests(status, scheduled_for);
