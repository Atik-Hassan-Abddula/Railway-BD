# RailWay BD

Bangladesh railway booking platform: one Next.js application containing both the frontend (App Router) and the backend (Route Handlers, Mongoose, Better Auth, Zod).

## Tech stack

- Next.js 16.5.1 (App Router, Turbopack, Cache Components)
- React 19 + TypeScript (strict)
- MongoDB + Mongoose 9
- Better Auth 1.7 (MongoDB adapter, email/password)
- Zod 4
- SSLCommerz (payment gateway, server-side validation)

## Getting started

```bash
npm install
cp .env.example .env.local   # macOS/Linux
# Copy-Item .env.example .env.local   # Windows PowerShell
npm run dev
```

The app runs at http://localhost:3000.

## Environment variables

See `.env.example` for the full list. Never commit real values and never prefix secrets with `NEXT_PUBLIC_`.

| Name | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string used by Mongoose and Better Auth |
| `BETTER_AUTH_SECRET` | Better Auth signing secret (generate with `openssl rand -hex 32`) |
| `BETTER_AUTH_URL` | Public URL of the app for Better Auth |
| `APP_BASE_URL` | Public base URL used for payment callbacks |
| `SSLCOMMERZ_STORE_ID` | SSLCommerz store id |
| `SSLCOMMERZ_STORE_PASSWORD` | SSLCommerz store password |
| `SSLCOMMERZ_IS_SANDBOX` | `true` for the sandbox gateway |
| `CRON_SECRET` | Bearer secret for the internal expiry endpoint |
| `GROQ_API_KEY` | Server-side Groq Cloud API key for the chatbot (never expose to clients) |
| `GROQ_MODEL` | Groq chat model id (default: `openai/gpt-oss-20b`) |
| `BOOTSTRAP_SUPER_ADMIN_EMAIL` | Email of the first Super Admin (CLI only) |
| `BOOTSTRAP_SUPER_ADMIN_PASSWORD` | Password for the first Super Admin (CLI only, min 12 chars) |
| `BOOTSTRAP_SUPER_ADMIN_NAME` | Optional display name for the first Super Admin |

## First Super Admin bootstrap

Roles live on the Better Auth `user` record (`role` additional field) and cannot be set through any public endpoint. Use the one-time CLI:

```bash
# 1. Set BOOTSTRAP_SUPER_ADMIN_* in .env.local (never commit it)
# 2. Run from the project root:
npm run bootstrap:super-admin
```

The script (`scripts/bootstrap-super-admin.mjs`):

- creates the user through Better Auth (the password is hashed by Better Auth, never stored in plaintext) or promotes an existing user with that email;
- refuses to run when a **different** SUPER_ADMIN already exists;
- is idempotent for the same bootstrap email;
- never prints the password.

Remove `BOOTSTRAP_SUPER_ADMIN_PASSWORD` from `.env.local` after the bootstrap succeeds.

## Initial data setup

All master data is created through the authenticated API (admin roles) in this order:

1. **Stations** - `POST /api/v1/stations` (ADMIN / SUPER_ADMIN).
2. **Trains** - `POST /api/v1/trains`.
3. **Coaches** - `POST /api/v1/coaches` with `trainId`.
4. **Seats** - `POST /api/v1/seats` with `coachId` (one seat per request; `seatService.generateForCoach` can bulk-create seats when exposed).
5. **Routes** - `POST /api/v1/routes` with ordered stops (station ids, distances, offsets).
6. **Schedules** - `POST /api/v1/schedules` with `trainId`, `routeId`, `departureAt`, `arrivalAt`.
7. **Fare rules** - `POST /api/v1/fare-rules` (see below).
8. **Journey inventory** - `POST /api/v1/journey-inventory` for the schedule's departure date (see below).

Bookings require an active fare rule and journey inventory for the schedule's departure day.

## Inventory setup

Inventory is per schedule + journey date (one document per departure).

- `GET /api/v1/journey-inventory` - list (`scheduleId`, `journeyDate`, `status`, `page`, `limit`)
- `GET /api/v1/journey-inventory?id=<id>` - details
- `POST /api/v1/journey-inventory` - create (`scheduleId`, `journeyDate`, optional `totalSeats`, `baseFare`, `status`)
- `PATCH /api/v1/journey-inventory?id=<id>` - update (`totalSeats`, `baseFare`, `status`)

Validation: the schedule must exist and not be cancelled/departed, the journey date must match the schedule's departure date, the train must have coaches and seats, and `totalSeats` cannot exceed the configured seats. Capacity changes are refused while seat reservations are active (checked atomically).

Requires `INVENTORY_READ` (ADMIN/SUPER_ADMIN) or `INVENTORY_MANAGE` (ADMIN/SUPER_ADMIN).

## Fare setup

Fare rules are effective-dated and scoped by optional `trainType` / `coachType`:

- `GET /api/v1/fare-rules` - list (`isActive`, `trainType`, `coachType`, `page`, `limit`)
- `GET /api/v1/fare-rules?id=<id>` - details
- `POST /api/v1/fare-rules` - create
- `PATCH /api/v1/fare-rules?id=<id>` - update

Fields: `name`, optional `trainType`, optional `coachType`, `baseRatePerKm`, `minimumFare`, `reservationCharge`, `vatPercent`, `effectiveFrom`, optional `effectiveTo`, `isActive`.

The most specific active rule wins (coach > train > generic). Overlapping active rules with the same scope are rejected. Fares are always calculated server-side from distance, seat class, train type and the schedule multiplier - the client never submits a price.

## Expiry scheduler

Pending bookings and seat holds expire after 10 minutes. The cleanup endpoint is:

```
GET|POST /api/v1/internal/expire-bookings
Authorization: Bearer <CRON_SECRET>
```

(or `x-cron-secret: <CRON_SECRET>`)

It is idempotent and concurrency-safe (atomic booking transitions, inventory restored from actually deleted reservations). It restores inventory - MongoDB TTL deletion is intentionally not used.

Configure your hosting cron to call it every few minutes, for example:

```
*/5 * * * *  curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://your-domain.com/api/v1/internal/expire-bookings
```

On Vercel, add a `vercel.json` cron entry (Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set). **No scheduler is active until you configure one.**

## API overview

All `/api/v1` responses use:

```json
{ "success": true, "data": {}, "meta": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 } }
{ "success": false, "error": { "code": "FORBIDDEN", "message": "..." } }
```

| Endpoint | Methods | Access |
| --- | --- | --- |
| `/api/auth/[...all]` | all | Better Auth (public) |
| `/api/v1/users` | GET, PATCH, POST | session; `all=true` and POST need `USER_MANAGE` |
| `/api/v1/trains` | GET, POST | session; POST `TRAIN_MANAGE` |
| `/api/v1/stations` | GET, POST | session; POST global admin |
| `/api/v1/routes` | GET, POST | session; POST `ROUTE_MANAGE` |
| `/api/v1/schedules` | GET, POST | session; POST `SCHEDULE_MANAGE` + station scope |
| `/api/v1/coaches` | GET, POST | session; POST global admin |
| `/api/v1/seats` | GET, POST | session; POST global admin |
| `/api/v1/bookings` | GET, POST, PATCH | session; POST `BOOKING_CREATE`; PATCH cancels a pending booking |
| `/api/v1/passengers` | GET, POST, PATCH, DELETE | session (own passengers only) |
| `/api/v1/payments` | GET | session (own payments) |
| `/api/v1/payments/initiate` | POST | session |
| `/api/v1/payments/success` | GET, POST | SSLCommerz callback (validated server-side) |
| `/api/v1/payments/fail` | GET, POST | SSLCommerz callback |
| `/api/v1/payments/cancel` | GET, POST | SSLCommerz callback |
| `/api/v1/payments/ipn` | POST | SSLCommerz IPN (validated server-side) |
| `/api/v1/refunds` | GET, POST, PATCH | session; PATCH `REFUND_MANAGE` |
| `/api/v1/notifications` | GET, PATCH | session (own notifications) |
| `/api/v1/fare-rules` | GET, POST, PATCH | `FARE_READ` / `FARE_MANAGE` |
| `/api/v1/journey-inventory` | GET, POST, PATCH | `INVENTORY_READ` / `INVENTORY_MANAGE` |
| `/api/v1/internal/expire-bookings` | GET, POST | `CRON_SECRET` header |
| `/api/v1/chat` | POST | Public RailWay BD assistant (Groq Cloud; no database access) |

## AI assistant

The `/api/v1/chat` endpoint powers the RailWay BD chatbot using Groq Cloud's OpenAI-compatible Chat Completions API (server-side only).

- Configure `GROQ_API_KEY` in `.env.local` (server-only; never expose it to clients and never use a `NEXT_PUBLIC_` prefix).
- Optional: set `GROQ_MODEL` (default: `openai/gpt-oss-20b`).
- Existing chatbot features are preserved: conversation history/continuation, saved conversation memory, and read-only Railway train search (`search_trains`) for public schedule/fare/availability lookups.
- The assistant does not perform booking, cancellation, payment, refund, or database mutation actions.

## Roles

`PASSENGER` (default), `STATION_MANAGER`, `TICKET_CHECKER`, `ADMIN`, `SUPER_ADMIN`.

Station-scoped roles only see stations, schedules, coaches and seats associated with their assigned stations. Admins and super admins are global.

## Scripts

```bash
npm run dev
npm run lint
npm run build
npm run start
npm run bootstrap:super-admin
```
