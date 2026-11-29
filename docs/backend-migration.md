# Moving all server logic into the API

**Goal (owner, 29 Nov 2026):** the database and every server rule live in `apps/api`. The web app (`apps/web`)
renders screens and forwards what people do; it holds no database connection and no business rules.

## How the web app talks to the API

- Server to server only. A Next.js server component or server action calls `api(email, path)` (`apps/web/lib/api.ts`).
  It signs a 60-second token with `INTERNAL_API_SECRET` naming the signed-in person
  (`@dosinex/shared/service-token`). The browser never calls the API and never sees the token.
- The API's `ServiceAuthGuard` checks the signature, audience and expiry on every request and gives handlers the
  caller's email. Handlers find what the caller owns from that email (never from an id the caller sends), so another
  person's record answers 404.
- Errors: the client throws `ApiError` with the status, so a screen can tell "not found" (404) from "the API is down"
  (502/504) and say so in words.

## Order of moves (one module per slice: endpoints + screens + tests, then delete the web copy)

| # | Module | Web code that goes | Status |
| - | ------ | ------------------ | ------ |
| 1 | Leads, owner side (list, unread, mark read) | `listLeads`, `countLeads`, `getUnreadCount`, `markLeadRead`, `markAllLeadsRead` | **Done** |
| 2 | Enquiry form (public, rate-limited, email to owner) | `lib/enquiry.ts`, `addLead`, leads store | Next |
| 3 | Accounts and sign-in (credentials, reset, sessions checked per request) | `credential-store`, `password-reset`, `accounts` | |
| 4 | Pages and content (draft, publish, collections, setup, CV layouts) | `site`, `collections`, `setup`, sites store | |
| 5 | Stats and views | `stats` store, `/api/view`, daily stats job | |
| 6 | Tailoring and CV import (AI providers, quotas) | `/api/tailor`, `/api/cv-import`, tailored store | |
| 7 | Billing (Paystack checkout, webhook, passes) | `billing`, `paystack`, payments store | |
| 8 | Recruiters: search, shortlist, messages, roles | `recruiters`, `discovery`, `sourcing`, `hiring` (roles) | |
| 9 | Assessments: build, schedule, take, mark | `hiring` (assessments), `assessment-ai`, files | |
| 10 | Admin console and demo | `admin`, `demo`, cron routes | |
| 11 | Remove `DATABASE_URL` and the stores from the web app | `lib/db`, `lib/store` | |

Each slice keeps the previous release working: the API's endpoints go live first, then the web switches.

## Hosting note

Render's free plan sleeps after 15 minutes without traffic and takes about a minute to wake. Once screens depend on
the API, a sleeping API makes the first page slow (the web gives up after 25 seconds and shows a retry message). Move
the API to Render **Starter** (always on) before more modules move.
