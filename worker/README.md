# KerjaMudah API — backend starter

## Environment secrets
Set these only as Cloudflare Worker secrets; never commit them:
- `DATABASE_URL`: Neon connection string for the KerjaMudah production branch/database.
- `JWT_SECRET`: random secret with at least 32 bytes.

Install and run locally:
```sh
npm install
npx wrangler secret put DATABASE_URL
npx wrangler secret put JWT_SECRET
npm run dev
``

Deploy only after testing in a staging environment:
```sh
npm run deploy
``

## Implemented starter endpoints
- `GET /api/health`: executes a simple database query.
- `POST /api/auth/register`: customer/provider registration; password stored as PBKDF2-SHA256 hash; provider profile is created atomically.
- `POST /api/auth/login`: verifies password and returns a 7-day signed JWT.
- `GET /api/me`: verifies JWT and returns the current active account.
- `GET /api/categories`: active service categories.
- `GET /api/services?q=...`: published services.
- `POST /api/orders`: authenticated customer creates a request; a provider cannot order their own service.

## Request examples
Register:
```json
{"full_name":"Nama Pengguna","email":"user@example.com","password":"minimal-10-karakter","role":"customer"}
```
Provider registration:
```json
{"full_name":"Nama Penyedia","email":"provider@example.com","password":"minimal-10-karakter","role":"provider","display_name":"Nama Usaha","city":"Jakarta"}
```
Login:
```json
{"email":"user@example.com","password":"minimal-10-karakter"}
```
Create order (Authorization: Bearer JWT):
```json
{"service_id":"UUID-LAYANAN","note":"Detail kebutuhan"}
```

## Not production-ready yet
Before a public launch, complete and test:
- Email/phone verification, password reset, account recovery, rate limiting and bot/abuse protection.
- Strict CORS allowlist, request-size limits, structured audit logs and security headers.
- Provider service create/edit/pause, image uploads, moderation and admin-only authorization.
- Customer/provider order history, provider accept/reject, delivery/submission, completion and dispute flow.
- Payment provider integration for marketplace split settlement, signed webhook verification, refunds and provider payouts.
- Terms, privacy notice, support process, tax/legal review, monitoring and backup/recovery tests.

No payment endpoint exists. Do not accept real payments or represent an order as paid. Never build an unlicensed escrow or hold customer money in a personal account. Test with a payment provider's sandbox first.
