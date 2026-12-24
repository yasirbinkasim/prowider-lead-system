# Prowider: lead generation and automatic distribution

https://prowider-lead-system-sigma.vercel.app/request-service

Next.js (App Router, TypeScript), PostgreSQL, Prisma, Tailwind.
Pages: `/request-service`, `/dashboard`, `/test-tools`.

## Local setup
Requires Node 18.18+ and PostgreSQL.

1. Create the database: `createdb prowider`
2. `cp .env.example .env` and set the variables below.
3. `npm install` (runs `prisma generate`)
4. `npm run db:setup` (creates the initial migration and seeds 3 services, 8 providers, rotation state)
5. `npm run dev`, then open http://localhost:3000

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `WEBHOOK_SECRET` | HMAC key for payment webhooks |
| `TEST_TOOLS_KEY` | Passcode for test tools (server only) |
| `NOTIFICATION_FAILURE_RATE` | 0 to 1 random email failure rate |

If you ran an earlier copy with a `Setting` table, run `npx prisma migrate dev`.

## Deployment (Vercel)
1. Run `db:setup` locally and commit `prisma/migrations`.
2. Create a hosted PostgreSQL database (Neon, Supabase, etc.).
3. From your machine, with `DATABASE_URL` set to its **direct** URL:
   `npx prisma migrate deploy && npx prisma db seed`
4. Import the repository into Vercel. Set the variables, using the **pooled** URL for `DATABASE_URL`
   (with PgBouncer in transaction mode, add `pgbouncer=true`).
5. Deploy, then verify with "Generate 20 at once" in `/test-tools`.

## API
Errors are `{ "error": "..." }`. "Test key" means header `x-test-key: $TEST_TOOLS_KEY`.

| Endpoint | Input | Result |
|---|---|---|
| `POST /api/leads` | `customerName, mobileNumber (10 digits), city, serviceId (1-3), description` | 201 `{id,status,pendingReason,providers}`; 400; 409 duplicate |
| `GET /api/providers` | query `q`, `service`, `p1`..`p8` (page per provider) | providers with quota and 5 leads per page |
| `POST /api/leads/retry-pending` | test key | `{checked, allocated}` |
| `POST /api/notifications/retry` | test key | `{sent, failed}` |
| `POST /api/subscribe` | `providerId` | 201 `{paymentId,status:"PENDING"}`; 404 |
| `POST /api/webhook/payment-success` | signed `{eventId,paymentId,eventType}` | 200 processed, ignored or duplicate; 400; 401; 404 |
| `GET /api/test/state` | test key | quotas, rotation, pending leads, failed notifications |
| `POST /api/test/webhook` | test key; `paymentId,eventType,eventId?,tamper?` | signs and delivers a test webhook |

`x-force-notification-failure: true` plus a test key, on lead creation or pending retry, makes those emails fail.

## Database design
- `Service` and `Provider` are many-to-many (which provider offers what).
- `Lead`: unique `(mobileNumber, serviceId)`, so one enquiry per number per service.
- `LeadAssignment`: junction with unique `(leadId, providerId)`, plus notification status, error and retry count.
- `AllocationState`: one round-robin cursor per service, so rotation survives restarts.
- `Payment` and `WebhookEvent` (unique `eventId`) keep payment and event history.
- `Provider.leadsReceivedCount` is usage since the last successful payment; assignment rows are the permanent history.

## Allocation rules
| Service | Mandatory | Rotating |
|---|---|---|
| 1 | 1 | two of 2, 3, 4 |
| 2 | 5 | two of 6, 7, 8 |
| 3 | 1, 4 | one of 2, 3, 5, 6, 7, 8 |

If a mandatory provider is inactive or out of quota, or fewer than 3 are eligible, the lead is saved as
`PENDING_ALLOCATION` with the reason and no assignments. Retry pending processes oldest first.
Quota resets only on a successful payment, not by calendar month.

## Concurrency and row locking
Each allocation is one interactive transaction:
1. Insert the lead (a duplicate fails here and rolls back).
2. `SELECT ... FOR UPDATE` on the service's `AllocationState` row.
3. `SELECT ... FOR UPDATE` on candidate providers, ordered by id.
4. Check eligibility, then write 3 assignments, counters and cursor.

A competing transaction waits for the locks, then reads the committed counts, so quota cannot be overshot.
The consistent lock order avoids deadlocks between services that share providers.
Pending retry also locks the lead row and rechecks its status.
Emails are sent after commit, so a failed email never undoes an allocation.

## Webhook security and idempotency
- `x-webhook-signature` is the hex HMAC-SHA256 of the raw body using `WEBHOOK_SECRET`,
  compared in constant time. Missing or wrong signatures get 401 and are logged.
- `eventId` is unique; the event insert and state change share a transaction, so a repeat
  (even concurrent) returns "Duplicate event ignored".
- Only a `PENDING` payment can change, so a second event for one payment cannot reset quota again.
- `payment.failed` marks the payment `FAILED`, records the event and leaves quota unchanged.
- There is no timestamp check; replays are blocked by `eventId`.

## Testing walkthrough
1. Tick **Force Notification Failure**, generate a lead, untick, then **Retry Failed Notifications**.
2. Generate 20 leads repeatedly until some are pending.
3. **Simulate Successful Payment** for the provider named in the reason, then **Retry Pending Allocations**.

## Limitations
The dashboard has no login and shows customer phone numbers. Add authentication before using real data.
Live updates use 3-second polling.
