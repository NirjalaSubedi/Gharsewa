# GharSewa

GharSewa is a production-oriented monorepo starter for a hyper-local household service marketplace in Nepal. It includes a Vite React/TypeScript client, an Express/TypeScript REST API, and a PostgreSQL schema.

## Requirements

- Node.js 20+
- npm 10+
- PostgreSQL 15+ (or Docker)

## Run locally

```bash
cp apps/server/.env.example apps/server/.env
npm install
docker compose up -d postgres
npm run db:migrate
npm run db:seed
npm run dev
```

The client runs at `http://localhost:5173` and the API at `http://localhost:4000`. On Windows PowerShell, copy the server env file with `Copy-Item apps/server/.env.example apps/server/.env`. If a PostgreSQL password contains special URL characters such as `#`, encode them in `DATABASE_URL` (for example, `#` becomes `%23`).

## Structure

```text
apps/
  client/       React + Vite + Tailwind UI
  server/
    src/
      config/          PostgreSQL connection pool
      controllers/     Request/business logic
      middleware/      JWT authentication middleware
      routes/          Express route modules
      types/           Shared TypeScript types
      index.ts         Express server entry point
```

## API

- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/verify-email` (OTP verification)
- `POST /api/auth/verify-otp` (compatibility alias)
- `POST /api/auth/login`
- `GET /api/auth/me` (authenticated user)
- `PATCH /api/auth/me` (authenticated user; updates `name`, `email`, `phone`, or `password`)
- `DELETE /api/auth/me` (authenticated user deletes their own account)
- `GET /api/auth/users` (admin only)
- `GET /api/auth/users/:id` (admin or the account owner)
- `PATCH /api/auth/users/:id` (account owner only)
- `DELETE /api/auth/users/:id` (account owner only)
- `GET /api/services`
- `POST /api/services` (admin role required) with `{ "name_en": "Plumbing", "name_np": "plumbing" }`
- `GET /api/providers?latitude=26.66&longitude=87.27&radiusKm=5&category=plumbing`
- `GET /api/provider/directory?sort=recent&limit=6` returns the latest verified, available providers.
- `POST /api/provider/:providerId/reports` (taker role required) with `{ "reason": "..." }` submits a provider report.
- `GET /api/admin/provider-reports` (admin role required) returns recent reports and the total report count for the admin overview.
- `POST /api/ai/estimate` with `{ "query": "Fix leaking pipe in Itahari", "latitude": 26.66, "longitude": 87.27, "city": "Itahari" }` returns an estimate, verified `providers` with distance-adjusted ranges, and `available_locations`. Coordinates and city may be `null` when unavailable. If Gemini is unavailable, the server uses active database categories and a low-confidence keyword estimate.
- Gemini tries `gemini-3.5-flash-lite` first for higher-volume, lower-cost requests, then falls back through `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, and `gemini-2.5-flash` before using the local estimate. Model quotas are project- and tier-specific; see [Google's rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) for the current limits on your AI Studio project.
- Set `GEMINI_API_KEY` in `apps/server/.env` for Gemini-generated estimates. Keep this key server-side and never expose it to the client.
- `POST /api/estimate` with `{ "prompt": "Fix leaking pipe" }` remains available as a legacy rule-based estimate endpoint.
- `POST /api/bookings` (taker role required) with `{ "providerId": "...", "totalPrice": 850, "taskDescription": "Fix leaking tap", "scheduledAt": "2026-11-01T10:00:00.000Z" }`
- `GET /api/bookings/:id/messages` (booking participant required)
- `POST /api/bookings/:id/messages` (booking participant required)
- `GET /api/admin/metrics`
- `PATCH /api/admin/providers/:id/verification`
- `PATCH /api/admin/providers/:id/block` with `{ "blocked": true }` (block or unblock a provider)
- `DELETE /api/admin/providers/:id` (permanently deletes the provider and cascaded bookings/messages)
- `GET /api/admin/users?role=taker|provider` (admin role required; returns account details)
- `GET /api/admin/categories` (admin role required)
- `POST /api/admin/categories` (admin role required) with `{ "name": "Plumbing", "description": "Pipe installation and repair" }`
- `DELETE /api/admin/categories/:id` (admin role required; permanently deletes the category and clears provider assignments)

Registration is two-step: `POST /api/auth/register` creates the user and sends a 6-digit OTP, then `POST /api/auth/verify-email` verifies the OTP. Provider registration uses `multipart/form-data` with `citizenship_front` and `citizenship_back` image files (maximum 5 MB each); files are stored privately and their URLs and verification status are kept in `provider_citizenship`, not `users`. Run `npm run db:migrate` before starting the API; this applies the database schema including account controls and provider report storage. Citizenship images default to `apps/server/uploads/provider-citizenship`; set `PROVIDER_CITIZENSHIP_UPLOAD_DIR` to a persistent private directory in deployed environments. The admin-only `GET /api/admin/provider-citizenship/:filename` endpoint serves stored images.

Email notifications use Gmail SMTP. Copy `apps/server/.env.example` to `apps/server/.env`, set `SMTP_USER` to the Gmail address that generated the app password, and set `SMTP_PASSWORD` to a newly generated app password without spaces. `MAIL_NOTIFY_TO` is optional and defaults to `SMTP_USER`. Successful registrations, logins, and bookings send notifications. Never commit `.env` or share an app password.
