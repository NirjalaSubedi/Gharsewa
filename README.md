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
- `POST /api/estimate` with `{ "prompt": "Fix leaking pipe" }`
- `POST /api/bookings` (taker role required) with `{ "providerId": "...", "totalPrice": 850, "taskDescription": "Fix leaking tap", "scheduledAt": "2026-11-01T10:00:00.000Z" }`
- `GET /api/bookings/:id/messages` (booking participant required)
- `POST /api/bookings/:id/messages` (booking participant required)
- `GET /api/admin/metrics`
- `PATCH /api/admin/providers/:id/verify`
- `POST /api/admin/categories` (admin role required) with `{ "name_en": "Plumbing", "name_np": "प्लम्बिङ", "category_slug": "plumbing", "base_price": 800 }`

Registration is two-step: `POST /api/auth/register` accepts the registration details and PostgreSQL generates/stores a 6-digit OTP before email delivery; `POST /api/auth/verify-email` accepts the emailed OTP with the same account details, creates the account, and returns `{ "token": "..." }`. `POST /api/auth/verify-otp` remains available as a compatibility alias. The registration request must not send an OTP. The verify request must include `email`, `otp`, `name`, `password`, `phone`, and optional `role`. Fetch the authenticated account separately with `GET /api/auth/me` using `Authorization: Bearer YOUR_TOKEN`. The API validates request bodies, uses parameterized SQL, and centralizes errors.

Email notifications use Gmail SMTP. Copy `apps/server/.env.example` to `apps/server/.env`, set `SMTP_USER` to the Gmail address that generated the app password, and set `SMTP_PASSWORD` to a newly generated app password without spaces. `MAIL_NOTIFY_TO` is optional and defaults to `SMTP_USER`. Successful registrations, logins, and bookings send notifications. Never commit `.env` or share an app password.
