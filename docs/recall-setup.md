# Putting Recall on staging

Recall is two apps and one database, next to Dosinex and never inside it.

| Part              | Where                                                                                            | Address                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `apps/recall-web` | Vercel, its own project                                                                          | `recall.dosinex.com` (staging: the `staging` branch address of the same project) |
| `apps/recall-api` | Render, its own service, Virginia                                                                | only recall-web calls it, except `/mcp` and sign-in for AI apps (section 7)      |
| `recall` database | Neon: the `dosinex-preview` project for staging, its own `dosinex-recall` project for production | not public                                                                       |

Use different secrets and a different database for staging and production.

## 1. Two secrets

Make each with `openssl rand -hex 32`. Keep them in the hosting settings, never in the repo or a chat.

| Secret        | Goes in                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Web secret    | `RECALL_WEB_SECRET` on recall-web **and** recall-api                                                     |
| Shared secret | `DOSINEX_SHARED_SECRET` on recall-api, **and** `RECALL_SHARED_SECRET` on Dosinex web and the Dosinex API |

## 2. Database (Neon)

Create a database called `recall`. Staging uses the `dosinex-preview` project, so it never sits beside live data. Copy two addresses: the pooled one and the direct one, both with `sslmode=require`.
The API creates its tables when it starts.

## 3. API (Render)

New web service from this repository, branch `staging`, Docker, Dockerfile path `./apps/recall-api/Dockerfile`, context `.`,
region Virginia, health check `/health`.

| Setting                                                                | Value                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                         | Neon, pooled                                                                                                                                                                                                                                                                                                                                             |
| `MIGRATION_DATABASE_URL`                                               | Neon, direct                                                                                                                                                                                                                                                                                                                                             |
| `RECALL_WEB_SECRET`, `DOSINEX_SHARED_SECRET`                           | step 1                                                                                                                                                                                                                                                                                                                                                   |
| `DOSINEX_API_URL`                                                      | the staging address of the Dosinex API                                                                                                                                                                                                                                                                                                                   |
| `RECALL_TESTERS`                                                       | the first emails allowed in, separated by commas. After that, people are added and removed in the admin dashboard                                                                                                                                                                                                                                        |
| `DEMO_ENABLED`                                                         | `true`                                                                                                                                                                                                                                                                                                                                                   |
| `RECALL_EXTENSION_IDS` (also on recall-web, the same list)             | empty, until the browser extension is in a store ([recall-extension.md](recall-extension.md))                                                                                                                                                                                                                                                            |
| `ANTHROPIC_API_KEY`                                                    | Recall's own key, with a spending limit. Leave empty to use the built-in rules                                                                                                                                                                                                                                                                           |
| `ELEVENLABS_API_KEY`                                                   | Online listening and a natural voice for the questions. Give the key Speech to Text and Text to Speech only, with a credit limit. Leave empty to use the person's device                                                                                                                                                                                 |
| `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Private Cloudflare R2 storage for videos people keep online. All four or none. The key needs Object Read & Write on that one bucket. The bucket stays private, and its CORS rule allows `PUT` and `GET` with `content-type` from Recall's own web address only. The log says "storage is ready" when it works. Leave empty and videos stay on the device |

A free service sleeps after 15 minutes, and the first visit then waits about a minute. Sorting pauses while it sleeps.

## 4. Web (Vercel)

New project from this repository, root directory `apps/recall-web`, with "Include files outside the root directory" on.

| Setting             | Value                          |
| ------------------- | ------------------------------ |
| `RECALL_API_URL`    | the address from step 3        |
| `RECALL_WEB_SECRET` | step 1                         |
| `DOSINEX_URL`       | the staging address of Dosinex |
| `DEMO_ENABLED`      | `true`                         |

One project serves both. The live settings sit under Production and build from `main`. The staging settings sit under Preview for the
`staging` branch, which has its own fixed address (`…-git-staging-…vercel.app`) behind the Vercel sign-in. Use different values for each.
The "Ignored Build Step" must let both branches through:
`[ "$VERCEL_GIT_COMMIT_REF" != "main" ] && [ "$VERCEL_GIT_COMMIT_REF" != "staging" ]`.

## 5. Dosinex

On Dosinex web: `RECALL_URL` (the address from step 4), `RECALL_API_URL` (the address from step 3) and `RECALL_SHARED_SECRET`. On the Dosinex API: `RECALL_SHARED_SECRET`. Recall's emails go out from there too, with the Dosinex email settings (`EMAIL_TYPE`, `RESEND_API_KEY`, `RESEND_FROM`). Set `RECALL_URL` there only when Recall is not at `https://recall.dosinex.com`: the links and the logo in the emails use it.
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

## 7. Direct connection for AI apps (optional)

Nothing here is needed for the rest of Recall. Until it is done, Account and the landing page say "Not available yet".

1. **Keep the API awake.** Move `recall-api` to a Render plan that does not sleep. AI apps give up after a few seconds.
2. **Choose the address that will stay.** People add it to their AI app, and changing it later breaks every connection. A name of
   your own is safer than the one Render gives: on the Render service add a custom domain such as `recall-api.dosinex.com`, create the
   record it shows where the DNS for `dosinex.com` is kept, and wait until Render says it is verified.
3. **Set two addresses on `recall-api`**, both or neither, starting with `https://` and with nothing after the name:

   | Setting                 | Value                                 |
   | ----------------------- | ------------------------------------- |
   | `RECALL_API_PUBLIC_URL` | the API's address from the line above |
   | `RECALL_WEB_URL`        | the address people open Recall at     |

4. **Check the address**: `<API address>/.well-known/oauth-protected-resource/mcp` answers "not found" while the switch is off.
5. **Switch it on**: Dosinex admin, Recall, Settings, "Direct connection to AI apps". The same address now shows a short answer.
6. **Try it** with an account on the list, before telling anyone: Account, AI apps, and follow the guide for Claude, then Codex, then
   ChatGPT on a Business, Enterprise or Edu workspace. For each one: connect, write "Send my career history to Recall", check the
   items under My memory, then remove the app in Account and see that it can no longer send.

Switching it off stops every connected app at once and keeps the list. Switching it on again brings them back.

Calls are limited for each connection and each person. The sign-in addresses are limited for each visitor address, which the API reads
from what Render passes on. Check on the hosted service that two people on different networks do not share one limit. Claude's
and ChatGPT's own servers collect tokens for all their users from shared addresses, so raise `RATE_LIMIT` (120 a minute) before
opening Recall to many people.

## Check it

1. `/health` on the API answers `{"ok":true}`.
2. **Try the demo** opens a filled-in account, on a computer and a phone.
3. **Continue with Dosinex** signs in someone on the list, and tells anyone else that it is a private test.
4. Share a CV, answer one question out loud, and save it as cues.

## What is verified

- On this repository's build: every journey in a real browser at phone and desktop size, with a stand-in for Dosinex.
- The API and its migrations on a real Postgres 18, as a user without administrator rights, with two copies starting together.
  The connection tables and tests also on a real Postgres 17.
- Online listening, a dropped line, the fallback to the device and reading out, against a stand-in for ElevenLabs. **Not yet with a real
  account:** after adding the key, answer one question out loud on a phone and check that words appear while speaking.
- The on-device listener with one recorded clip in Chrome on a laptop.
- The API's Docker image builds on Render, and the web app builds on Vercel (2026-12-23). The API stops at start-up until its
  secrets are set, as intended.

- On staging (2026-12-23): the landing page, prices, sign-in page and demo, opened in a real browser.

- Direct connection, on this repository's build (2026-12-23): the official MCP client signs in and sends history; approval, refusal
  and removal in a real browser; and the sign-in library accepts the client documents that Claude, Claude Code, ChatGPT and Codex publish.

Not verified: a real connection from Claude, Codex or ChatGPT, which needs a hosted address; sign-in between the two hosted apps, Neon itself, answers written by Claude, phones and real microphones.
