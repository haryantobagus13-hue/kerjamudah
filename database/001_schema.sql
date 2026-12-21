-- KerjaMudah schema already provisioned in Neon project damp-meadow-06243727.
-- This file is a reference migration; do not run blindly on an existing database.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- Initial tables: users, provider_profiles, service_categories, services, orders,
-- payment_records, reviews, provider_subscriptions, featured_promotions.
-- Payment, payout, disputes, audit logs and row-level security policies remain
-- pending before handling real customer funds.