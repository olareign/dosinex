# Deploying the API (Render)

The API (`apps/api`, NestJS) runs on Render from the root `Dockerfile`; `render.yaml` describes the service. The web app
stays on Vercel. Both use the same Neon database and the same migration files (`packages/shared/migrations`).

## What it does today

- `GET /health`: 200 with `{ status, db, redis }` when the database answers, 503 when it does not. Redis being down is
  reported but does not fail the check (only the jobs pause).
- Migrations: the container runs `dist/database/migrate-cli.js` before the server unless `SKIP_MIGRATIONS=true`. It holds
  a Postgres advisory lock, so two instances starting together take turns, and it records each file in
  `schema_migrations`, the same table `pnpm --filter @dosinex/web db:migrate` uses.
- Reminders (when `JOBS_ENABLED=true` and `REDIS_URL` is set): a BullMQ job at five past every hour claims everyone whose
  assessment closes within its reminder window and emails them. Claiming happens in the database before the email, so
  the web app's daily Vercel cron (`/api/cron/reminders`) can keep running as a fallback without sending twice.

## Settings

| Key                      | Where it comes from                                                 | Required             |
| ------------------------ | ------------------------------------------------------------------- | -------------------- |
| `DATABASE_URL`           | Neon > dosinex > Connect, **pooled** string (`-pooler` host)        | yes                  |
| `MIGRATION_DATABASE_URL` | Neon, the **direct** string (advisory locks need a real session)    | when migrating       |
| `WEB_ORIGIN`             | `https://dosinex.com` (CORS)                                        | yes                  |
| `PUBLIC_WEB_URL`         | `https://dosinex.com` (links in emails)                             | yes                  |
| `REDIS_URL`              | Render Key Value > Connect > **internal** URL, same region as the API | for jobs            |
| `JOBS_ENABLED`           | `true` once `REDIS_URL` is set                                      | no (default false)   |
| `EMAIL_TYPE`             | `off`, or `resend` once the sender domain is verified               | no (default off)     |
| `RESEND_API_KEY`, `RESEND_FROM` | Resend dashboard; the same values as the web app's `AUTH_RESEND_KEY` / `RESEND_FROM` | with resend |
| `SKIP_MIGRATIONS`        | `true` while production migrations are applied by hand              | no                   |

The server refuses to start, naming the setting, when `DATABASE_URL` is missing, when `EMAIL_TYPE=resend` lacks its key
or sender, when console mail is used in production, or when jobs are on without Redis. Values never appear in the error.

## Region and Redis

Neon's `dosinex` project is in AWS us-east-1, so the API runs in Render's **Virginia** region. A Render Key Value is only
reachable from services in its own region. The account's one free Key Value (`ajo-redis`) belongs to another product
and is in Ohio, so it is not used. To turn the jobs on: create a **Starter** Key Value in Virginia with the
`noeviction` policy (BullMQ needs keys kept), copy its internal URL into `REDIS_URL`, set `JOBS_ENABLED=true`, redeploy.

## Releasing a schema change

1. Take a Neon branch (backup) of `main`.
2. Either run `pnpm --filter @dosinex/web db:migrate` against production, or set `SKIP_MIGRATIONS=false` and redeploy
   the API (it migrates on start).
3. Then deploy the code that needs it. Migrations are additive, so the previous release keeps working meanwhile.

## Free-plan limits (write them down, upgrade before real load)

- The service sleeps after 15 minutes without traffic; the first request takes about a minute and the hourly job only
  runs while it is awake.
- One instance, no pre-deploy step (migrations run in the container command).

## What is verified

Checked locally against Postgres 16 and Redis 7 in Docker: migrations apply in order and a second run is a no-op;
`/health` answers 200 with both up and reports Redis down without failing; the hourly schedule is registered in Redis
once; unit tests cover configuration, mail and the reminder sweep (claim first, demo pages skipped, one failure does
not stop the rest). Not verified: a live Resend send from the API, and the job on Render (needs a Key Value).

## Staging's Redis

Staging uses its own small Redis, `dosinex-redis-staging` on Render (`infra/staging-redis`, free plan), so tests never touch
the live Upstash database. It answers the same calls as Upstash and forgets everything when it restarts or sleeps: page
address index, view counts, reset links and sign-in limits. Staging only.

| Setting | Where | Value |
| --- | --- | --- |
| `SRH_TOKEN` | Render, `dosinex-redis-staging` | a secret of at least 32 characters (`openssl rand -hex 32`) |
| `UPSTASH_REDIS_REST_TOKEN` | Vercel, Preview, branch `staging` | the same secret |
| `UPSTASH_REDIS_REST_URL` | Vercel, Preview, branch `staging` | the address of `dosinex-redis-staging` |
