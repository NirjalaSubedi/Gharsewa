# GharSewa

GharSewa is a monorepo for a hyper-local household service marketplace in Nepal. It connects **takers** (customers) with verified local **providers** (plumbers, electricians, cleaners, etc.), with an **admin** role that manages categories, provider verification, and account controls.

## Tech stack

| Layer | Technology |
| --- | --- |
| Client | React 18 + Vite + TypeScript + Tailwind CSS |
| API server | Node.js 20+ + Express + TypeScript |
| Database | PostgreSQL 15+ (pg pool) |
| Auth | JWT + bcrypt, two-step email OTP registration |
| AI estimates | Google Gemini (`@google/genai`) with local fallback |
| Email | Gmail SMTP via nodemailer |
| Storage | Local disk (`apps/server/uploads`) for profile photos and citizenship images |

## Repository structure

```text
Gharsewa/
├─ docker-compose.yml        # PostgreSQL 16 (Alpine) for local dev
├─ package.json              # npm workspaces + root scripts
└─ apps/
   ├─ client/                # React + Vite + Tailwind UI
   │  └─ src/
   │     ├─ taker/           # Taker pages: home, services, provider detail,
   │     │                    # booking, bookings, favorites, messages, profile
   │     ├─ providers/       # Provider dashboard, work, income, messages, profile, reviews, tasks
   │     ├─ admin/           # Admin dashboard (metrics, bookings, users, categories, reports)
   │     ├─ components/      # Shared UI (chat button, notification bell, star icon)
   │     └─ pages/           # Sign-in page
   └─ server/
      ├─ .env                # Server environment (not committed)
      ├─ src/
      │  ├─ server.ts        # Express entry point
      │  ├─ config/          # Env loading + PostgreSQL pool
      │  ├─ controllers/     # Business logic (auth, bookings, providers, categories,
      │  │                    # favorites, notifications, reports, estimates)
      │  ├─ routes/          # Express route modules
      │  ├─ middleware/      # JWT auth, role checks, file uploads, provider approval
      │  ├─ services/        # Email, chat retention, photo/citizenship storage, estimate fallback
      │  ├─ db/
      │  │  ├─ migrate.ts    # SQL migration runner
      │  │  └─ migrations/   # 001–011 schema migrations
      │  └─ types/           # Shared TypeScript types
      └─ uploads/            # Profile photos + citizenship images (gitignored)
```

## Requirements

- Node.js 20+
- npm 10+
- Docker (for the bundled PostgreSQL), or any local PostgreSQL 15+ instance

## Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start PostgreSQL**

   ```bash
   docker compose up -d postgres
   ```

   This creates user `gharsewa`, password `gharsewa`, database `gharsewa` on port `5432`.

3. **Create the server env file** at `apps/server/.env` (there is no checked-in `.env.example`; the env file is gitignored). Minimal contents:

   ```ini
   PORT=5000
   DATABASE_URL=postgresql://gharsewa:gharsewa@localhost:5432/gharsewa
   JWT_SECRET=<long random string>
   JWT_EXPIRES_IN=7d
   ADMIN_EMAIL=admin@example.com
   ADMIN_PASSWORD=<admin password>

   # Optional: Gmail SMTP notifications
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=you@gmail.com
   SMTP_PASSWORD=<app password, no spaces>

   # Optional: Gemini-powered service estimates
   GEMINI_API_KEY=<key>
   ```

   Server env variables:

   | Variable | Default | Purpose |
   | --- | --- | --- |
   | `PORT` | `5000` | API port |
   | `DATABASE_URL` | — | PostgreSQL connection string (URL-encode special characters, e.g. `#` → `%23`) |
   | `JWT_SECRET` | — | Token signing secret |
   | `JWT_EXPIRES_IN` | `7d` | Token lifetime |
   | `CORS_ORIGIN` | `http://localhost:5173` | Allowed client origin |
   | `ADMIN_EMAIL` / `ADMIN_PASSWORD` | — | Seeded admin account |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | — | Gmail SMTP for notification emails |
   | `MAIL_NOTIFY_TO` | `SMTP_USER` | Where notifications are sent |
   | `GEMINI_API_KEY` | — | Enables Gemini estimates; without it the local fallback is used |
   | `PROVIDER_CITIZENSHIP_UPLOAD_DIR` | `apps/server/uploads/provider-citizenship` | Where citizenship images are stored |

4. **Run the migrations** (applies `apps/server/src/db/migrations/*.sql` in order, including account controls, provider workflow, favorites, notifications, reports, etc.)

   ```bash
   npm run db:migrate
   ```

   Current migrations: `001_provider_citizenship`, `002_admin_account_controls`, `003_profile_photo`, `004_provider_workflow`, `005_provider_service_price`, `006_remove_provider_availability`, `007_booking_reference_codes`, `008_provider_favorites`, `009_notifications`, `010_booking_service_address`, `011_provider_reports`.

   > Note: `npm run db:seed` exists in the scripts but no `seed.ts` file is currently present in the repo, so it will fail until it is restored. The admin account is created via `ADMIN_EMAIL`/`ADMIN_PASSWORD` instead.

## Run locally

```bash
npm run dev
```

This runs the API (`tsx watch`, port **5000**) and the client (Vite, port **5173**) concurrently.

- Client: `http://localhost:5173`
- API: `http://localhost:5000` (health check at `GET /api/health`)

The client reads the API base URL from `VITE_API_URL` and falls back to `http://localhost:5000`. On Windows PowerShell, copy env files with `Copy-Item` instead of `cp`.

### Other root scripts

```bash
npm run build       # build server (tsc) and client (vite)
npm run typecheck   # typecheck both workspaces
npm run db:migrate  # run database migrations
```

## Client routes

Routing is path-based (no router library; see [`main.tsx`](apps/client/src/main.tsx)):

| Path | Page |
| --- | --- |
| `/` | Taker home (provider directory, services, recent reviews) — providers are redirected to `/provider/dashboard` when logged in |
| `/signin` | Sign in / register (two-step OTP for email; providers upload citizenship photos) |
| `/services` | Service categories |
| `/providers/:id` | Provider detail (reviews, services, favorite/booking actions) |
| `/providers/:id/book` | Booking flow for a provider |
| `/taker/bookings` | Taker's bookings |
| `/taker/favorites` | Saved providers |
| `/messages` | Taker booking conversations |
| `/taker/profile` | Taker profile (edit, password, photo, delete account) |
| `/provider/*` | Provider dashboard: work (bookings), income, messages, profile, reviews |
| `/admin` | Admin dashboard: metrics, bookings, users, categories, provider reports, verification/block controls |

## API

All routes are mounted under `/api`. Roles: `taker`, `provider`, `admin` (JWT in `Authorization: Bearer`).

### Public

- `GET /api/health`
- `GET /api/auth/categories` — active service categories
- `GET /api/auth/profile-photo/:filename` — public profile photo
- `POST /api/auth/register` — two-step: creates user, sends 6-digit OTP. Providers use `multipart/form-data` with `citizenship_front` and `citizenship_back` (≤ 5 MB each), stored privately in `provider_citizenship`
- `POST /api/auth/verify-email` — verifies the OTP (`POST /api/auth/verify-otp` is a compatibility alias)
- `POST /api/auth/login`
- `GET /api/provider/directory?sort=recent&limit=6` — verified providers; supports `latitude`, `longitude`, `radiusKm`, `category` query filters
- `GET /api/provider/directory/:id` — public provider details
- `GET /api/provider/stats/provider-count`
- `GET /api/provider/reviews/recent`
- `POST /api/estimate` — legacy rule-based estimate `{ "prompt": "Fix leaking pipe" }`
- `POST /api/ai/estimate` — Gemini estimate `{ "query", "latitude", "longitude", "city" }` (coordinates/city may be `null`). Tries `gemini-3.5-flash-lite` first, then falls back through `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-2.5-flash`; if Gemini is unavailable it uses active database categories and a low-confidence keyword estimate. Set `GEMINI_API_KEY` server-side and never expose it to the client.

### Authenticated user

- `GET /api/auth/me`
- `PATCH /api/auth/profile` (taker) — updates name/location, optional profile photo upload
- `PATCH /api/auth/password` (taker)
- `GET /api/notifications` — personal notification list
- `POST /api/notifications/read-all`
- `DELETE /api/notifications/clear-all`
- `PATCH /api/notifications/:id/read`

### Taker

- `POST /api/bookings` — create booking `{ "providerId", "totalPrice", "taskDescription", "scheduledAt", "customerPhone", "serviceAddress" }`
- `GET /api/bookings` — taker's bookings
- `GET /api/bookings/:id/messages` / `POST /api/bookings/:id/messages` — booking chat (booking participant only)
- `DELETE /api/bookings/:id/conversation` — hide a finished conversation
- `POST /api/bookings/:id/review` — rate a completed booking
- `GET /api/provider/favorites` — saved providers
- `POST /api/provider/favorites/:providerId` / `DELETE /api/provider/favorites/:providerId`
- `POST /api/provider/:providerId/reports` — submit a provider report `{ "reason" }`

### Provider (approved providers for booking endpoints)

- `GET /api/provider/profile` — provider's own account
- `PATCH /api/provider/profile` — update profile/services; optional citizenship re-upload
- `PATCH /api/provider/password`
- `DELETE /api/provider/account` — self-delete
- `PATCH /api/provider/citizenship` — re-upload citizenship images
- `GET /api/provider/citizenship/:filename` — view own citizenship image
- `GET /api/provider/bookings` — incoming bookings
- `PATCH /api/provider/bookings/:id` — accept/decline/complete a booking
- `GET /api/provider/bookings/:id/messages` / `POST /api/provider/bookings/:id/messages`
- `GET /api/provider/reviews` — reviews of the provider

### Admin

- `GET /api/admin/metrics`
- `GET /api/admin/bookings`
- `GET /api/admin/provider-reports` — recent reports + total count
- `GET /api/admin/users?role=taker|provider`
- `GET /api/admin/categories` / `POST /api/admin/categories` `{ "name", "description" }` / `DELETE /api/admin/categories/:id`
- `PATCH /api/admin/providers/:id/verification`
- `PATCH /api/admin/providers/:id/block` `{ "blocked": true }`
- `DELETE /api/admin/providers/:id` — deletes the provider and cascaded bookings/messages
- `GET /api/admin/provider-citizenship/:filename` — serve stored citizenship images

## Operational notes

- **Emails**: notification emails use Gmail SMTP. Generate an app password for `SMTP_USER` and put it in `SMTP_PASSWORD` with the spaces removed. Successful registrations, logins, and bookings trigger notifications. Never commit `.env` or share an app password.
- **Uploads**: profile photos and citizenship images are stored on local disk and served from `/uploads`. Point `PROVIDER_CITIZENSHIP_UPLOAD_DIR` at a persistent directory in deployed environments.
- **Chat retention**: finished/hidden booking conversations expire automatically; the server runs a cleanup timer every 5 minutes (`deleteExpiredBookingMessages`).
- **Security**: `.env` and `apps/server/uploads/` are gitignored. Keep `JWT_SECRET` long and random, and keep the Gemini key server-side.
