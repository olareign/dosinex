# Putting Recall on staging

Recall is two apps and one database, next to Dosinex and never inside it.

| Part | Where | Address |
| --- | --- | --- |
| `apps/recall-web` | Vercel, its own project | `recall.dosinex.com` (staging: the address Vercel gives it, or `recall-staging.dosinex.com`) |
| `apps/recall-api` | Render, its own service, Virginia | private use: only recall-web calls it |
| `recall` database | Neon: the `dosinex-preview` project for staging, its own `dosinex-recall` project for production | not public |

Use different secrets and a different database for staging and production.

## 1. Two secrets

Make each with `openssl rand -hex 32`. Keep them in the hosting settings, never in the repo or a chat.

| Secret | Goes in |
| --- | --- |
| Web secret | `RECALL_WEB_SECRET` on recall-web **and** recall-api |
| Shared secret | `DOSINEX_SHARED_SECRET` on recall-api, **and** `RECALL_SHARED_SECRET` on Dosinex web and the Dosinex API |

## 2. Database (Neon)

Create a database called `recall`. Staging uses the `dosinex-preview` project, so it never sits beside live data. Copy two addresses: the pooled one and the direct one, both with `sslmode=require`.
The API creates its tables when it starts.

## 3. API (Render)

New web service from this repository, branch `staging`, Docker, Dockerfile path `./apps/recall-api/Dockerfile`, context `.`,
region Virginia, health check `/health`.

| Setting | Value |
| --- | --- |
| `DATABASE_URL` | Neon, pooled |
| `MIGRATION_DATABASE_URL` | Neon, direct |
| `RECALL_WEB_SECRET`, `DOSINEX_SHARED_SECRET` | step 1 |
| `DOSINEX_API_URL` | the staging address of the Dosinex API |
| `RECALL_TESTERS` | the first emails allowed in, separated by commas. After that, people are added and removed in the admin dashboard |
| `DEMO_ENABLED` | `true` |
| `ANTHROPIC_API_KEY` | Recall's own key, with a spending limit. Leave empty to use the built-in rules |
| `ELEVENLABS_API_KEY` | Online listening and a natural voice for the questions. Give the key Speech to Text and Text to Speech only, with a credit limit. Leave empty to use the person's device |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Private Cloudflare R2 storage for videos people keep online. All four or none. The key needs Object Read & Write on that one bucket. The bucket stays private, and its CORS rule allows `PUT` and `GET` with `content-type` from Recall's own web address only. The log says "storage is ready" when it works. Leave empty and videos stay on the device |

A free service sleeps after 15 minutes, and the first visit then waits about a minute. Sorting pauses while it sleeps.

## 4. Web (Vercel)

New project from this repository, root directory `apps/recall-web`, with "Include files outside the root directory" on.

| Setting | Value |
| --- | --- |
| `RECALL_API_URL` | the address from step 3 |
| `RECALL_WEB_SECRET` | step 1 |
| `DOSINEX_URL` | the staging address of Dosinex |
| `DEMO_ENABLED` | `true` |

The staging project keeps these settings under Production, and its short address shows the project's Production deployment. A
push to `staging` only makes a preview, so afterwards deploy the `staging` branch to that project's Production. The live site is
a different project and is not affected.

## 5. Dosinex

On Dosinex web: `RECALL_URL` (the address from step 4), `RECALL_API_URL` (the address from step 3) and `RECALL_SHARED_SECRET`. On the Dosinex API: `RECALL_SHARED_SECRET`.
Without them Dosinex behaves exactly as before and its Recall addresses answer "not found". Without `RECALL_API_URL` only the
Recall side of the admin dashboard is off, and it says so.

The admin dashboard itself needs `ADMIN_ENCRYPTION_KEY` (`openssl rand -hex 32`, a different one for staging) and a first Owner:
`pnpm admin:owner --email … --name …` in `apps/web`, with that environment's `DATABASE_URL` and `NEXT_PUBLIC_SITE_URL`.

## 6. Domain

1. In Vercel, on the Recall project, add `recall.dosinex.com`. Vercel shows the record to create.
2. Create that record where the DNS for `dosinex.com` is kept. An exact name wins over the `*.dosinex.com` record used for
   portfolio pages, and `recall` is reserved, so no portfolio can take it.
3. If Vercel says the domain belongs to another project, move that one name to the Recall project.
4. Change `RECALL_URL` on Dosinex web to `https://recall.dosinex.com`.

## Check it

1. `/health` on the API answers `{"ok":true}`.
2. **Try the demo** opens a filled-in account, on a computer and a phone.
3. **Continue with Dosinex** signs in someone on the list, and tells anyone else that it is a private test.
4. Share a CV, answer one question out loud, and save it as cues.

## What is verified

- On this repository's build: every journey in a real browser at phone and desktop size, with a stand-in for Dosinex.
- The API and its migrations on a real Postgres 18, as a user without administrator rights, with two copies starting together.
- Online listening, a dropped line, the fallback to the device and reading out, against a stand-in for ElevenLabs. **Not yet with a real
  account:** after adding the key, answer one question out loud on a phone and check that words appear while speaking.
- The on-device listener with one recorded clip in Chrome on a laptop.
- The API's Docker image builds on Render, and the web app builds on Vercel (2026-12-23). The API stops at start-up until its
  secrets are set, as intended.

- On staging (2026-12-23): the landing page, prices, sign-in page and demo, opened in a real browser.

Not verified: sign-in between the two hosted apps, Neon itself, answers written by Claude, phones and real microphones.
