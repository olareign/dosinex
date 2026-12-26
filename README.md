# Dosinex

Dosinex gives anyone with work to show a portfolio page, a CV people can download in the layout you choose, tailoring of
that CV to a job with AI, and an inbox for enquiries. Live at <https://dosinex.com>.

- The original brief: [`docs/prd.md`](docs/prd.md) (written for civil engineers, before the product opened to every profession)
- The original look of the public pages: [`docs/design-system.md`](docs/design-system.md)

A pnpm + Turborepo workspace laid out like d-scims:

| Folder            | What                                                                                       | Hosted on |
| ----------------- | ------------------------------------------------------------------------------------------ | --------- |
| `apps/web`        | Next.js (App Router): public pages, CMS, sign-in, recruiter workspace, server actions      | Vercel    |
| `apps/api`        | NestJS: health, the hourly reminder job (BullMQ), and the domain modules as they move over | Render    |
| `packages/shared` | `@dosinex/shared`: the database shape, the migration files and runner, shared rules        | (library) |

Postgres is Neon (one database, shared), Redis is Upstash for the web (rate limits, counters) and a Render Key Value for
the API's queues. Modules move from the web app to the API one at a time; see `docs/decisions.md` and
[`docs/deploy-api.md`](docs/deploy-api.md). The old `olareign/dosinex-api` repo is superseded by `apps/api`.

MVP1, the single Next.js app before the monorepo, is kept as the `mvp1` tag and branch.

## Setup

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # then fill it in, see below
pnpm dev                                       # http://localhost:3000
```

### Web environment (`apps/web/.env.local`)

| Variable                                             | Needed for                                                                                                                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Everything. Upstash console → database → REST API.                                                                                                                                                |
| `AUTH_SECRET`                                        | Sessions. Generate with `npx auth secret` (≥ 32 chars).                                                                                                                                           |
| `AUTH_RESEND_KEY`, `RESEND_FROM`                     | Magic-link email. Optional in development: without a key the link is printed to the dev server.                                                                                                   |
| `NEXT_PUBLIC_SITE_URL`                               | Absolute links (e.g. `http://localhost:3000`).                                                                                                                                                    |
| `ADMIN_ENCRYPTION_KEY`                               | Admin console. 32+ random characters (`openssl rand -base64 48`). Blank = the console is off.                                                                                                     |
| `BLOB_READ_WRITE_TOKEN`                              | Image uploads, and the copies of project website pictures (see Project previews).                                                                                                                 |
| `GROQ_API_KEY`                                       | Optional. Switches on Tailor to a job for everyone (standard AI, Groq's free plan).                                                                                                               |
| `GROQ_MODEL`                                         | Optional. Default `openai/gpt-oss-120b`; must support strict structured output.                                                                                                                   |
| `GROQ_DAILY_LIMIT`                                   | Optional. Standard runs per day across all accounts. Default 40 (Groq free: ~200K tokens a day).                                                                                                  |
| `GOOGLE_ANALYTICS_KEY`                               | API only. Optional. A Google service account key (the JSON file, or that in base64) that is a Viewer of both Analytics properties. Without it the admin's Visitors page says it is not connected. |
| `ANTHROPIC_API_KEY`                                  | Optional. Claude writes Tailor to a job for Pro accounts. Without it they use the standard AI.                                                                                                    |
| `ANTHROPIC_MODEL`                                    | Optional. Default `claude-opus-5-5`; `claude-sonnet-5-5` is faster and cheaper.                                                                                                                   |
| `SCREENSHOT_URL_TEMPLATE`                            | Optional. Screenshot service for project previews; `{url}` is replaced by the link. Default: Microlink.                                                                                           |

The web app validates these on first use (`apps/web/lib/env.ts`) and fails with a list of what's missing.

### Redis without an Upstash account

Run Redis behind Upstash's REST emulator ([SRH](https://github.com/hiett/serverless-redis-http)):

```bash
docker run -d --name sp-redis -p 6379:6379 redis:7
docker run -d --name sp-srh -p 8079:80 -e SRH_MODE=env -e SRH_TOKEN=local-dev-token -e SRH_CONNECTION_STRING=redis://host.docker.internal:6379 hiett/serverless-redis-http:latest
```

Then set `UPSTASH_REDIS_REST_URL=http://localhost:8079` and `UPSTASH_REDIS_REST_TOKEN=local-dev-token`.

Note: `@upstash/ratelimit` sends Lua scripts with an Upstash-only flag (`allow-key-locking`) that open-source
Redis rejects. Against a plain Redis the contact form logs `rate limiter unavailable` and fails open (the
enquiry still goes through). On Upstash the limit (5 per IP per hour) is enforced.

Without `AUTH_RESEND_KEY` in development, sign-in links and enquiry notifications are printed to the dev
server log instead of emailed.

## Deploying the web app to Vercel

Set Vercel → Project → Settings → **Root Directory** to `apps/web`. `apps/web/vercel.json` pins the framework to Next.js and the pnpm install/build commands, so the build is right even if
the project was imported before the code existed (Vercel then detects the framework as "Other" and every build
fails looking for a `public` output folder).

Set these in Vercel → Project → Settings → Environment Variables for **Production** (and Preview if you use it):

| Variable                                             | Notes                                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Upstash database (REST)                                                                   |
| `AUTH_SECRET`                                        | `npx auth secret`                                                                         |
| `AUTH_RESEND_KEY`                                    | **Required in production**: the app refuses to serve without it                           |
| `RESEND_FROM`                                        | e.g. `Dosinex <no-reply@your-verified-domain>` (the domain must be verified in Resend)    |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`                   | optional backup sender when Resend's limit is reached; see `docs/email.md`                |
| `NEXT_PUBLIC_SITE_URL`                               | the production URL, `https://dosinex.com` (links, sitemap, canonical and OG, email links) |
| `ADMIN_ENCRYPTION_KEY`                               | switches on `/admin`; different per environment, never changed afterwards                 |
| `BLOB_READ_WRITE_TOKEN`                              | added automatically when you connect a Vercel Blob store                                  |

Production deploys come from pushes to `main`. `vercel` from the CLI creates a Preview; use `vercel --prod` for production.

## Scripts

| Script                         | Does                                |
| ------------------------------ | ----------------------------------- |
| `pnpm dev`                     | Web on :3000                        |
| `pnpm test`                    | Unit tests (in-memory Redis fake)   |
| `pnpm typecheck`               | `tsc --noEmit`                      |
| `pnpm lint`                    | ESLint                              |
| `pnpm format` / `format:check` | Prettier                            |
| `pnpm build`                   | Production builds (need no secrets) |

## Page designs

The public page (`/{slug}`) comes in three designs. The owner picks one in **Dashboard → Design** (with a live desktop and
phone preview of their saved draft, before choosing); visitors never choose. The choice is `settings.pageTemplate` in the
site document, so it reaches the public page on **Publish** like everything else. Pages saved before the setting existed
get the default (Spotlight).

| Design    | Look                                                                                          | Suits                                        |
| --------- | --------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Spotlight | Dark full-bleed opening, photo with floating chips, competency ticker, large picture tiles    | Freelancers, creators, builders              |
| Editorial | Warm paper, serif headings, arched portrait, projects as an index, career as a story          | Job seekers, teachers, nurses, researchers   |
| Bento     | Colour-tinted card grid; who, where, now, WhatsApp and CV are all visible in the first screen | Anyone sharing the link from a phone or chat |

All three render the same content and behave the same: WhatsApp, enquiry form, CV download, view counting, theme toggle
and the privacy switches. Only layout, type and colour differ.

- `content/page-templates.ts` holds the ids and descriptions (add a design there, then in `ProfilePage.tsx`).
- `components/public/templates/` has one file per design for the opening, plus `shared.tsx` (header, experience,
  credentials, testimonials, contact, footer) and `ProjectShowcase.tsx` (the filter and project list, drawn per design).
  Shared sections carry the same markup in every design; each design restyles them through `.tpl--{id}`.
- Styles: `styles/tpl-base.css` plus `tpl-spotlight.css`, `tpl-editorial.css`, `tpl-bento.css`. Editorial and Bento
  override the colour tokens for both themes; Spotlight keeps its opening and closing dark in either theme. Colours come
  from tokens, and scroll fade-ins (`TemplateEffects`) switch themselves off for reduced motion and without JavaScript.
- Editorial's serif (Fraunces) is loaded only on pages wearing that design.
- The project detail page (`/{slug}/projects/{id}`) follows the page's design too (`templates/ProjectDetail.tsx`,
  `styles/tpl-project.css`), so a visitor stays in one look.
- `/preview?design=bento` shows the owner's draft in another design without saving; `&embed=1` drops the banner.

## CV templates

A page can offer its visitors up to four CV layouts. Each is the same content, drawn differently, as a PDF generated on
request from the published page (`/api/cv/{slug}?template=…`).

| Template       | Look                                     | Best for                                |
| -------------- | ---------------------------------------- | --------------------------------------- |
| Classic        | Serif, centred name, underlined headings | Government, law, academia, engineering  |
| Modern         | Sans-serif, one accent colour (default)  | Tech and most professions               |
| Projects first | Sans-serif, projects ahead of experience | Engineers, freelancers, career changers |
| Minimal        | Sans-serif, no lines or colour at all    | Maximum compatibility                   |

**The owner chooses which layouts their page offers**, and which is the default, in the dashboard under
**Dashboard → CV** (every layout is on by default; Modern is the default). The same page shows a live preview of your saved draft in any layout, as the real PDF (`/api/cv/preview`, signed-in owner only, never cached). The choice is part of the draft, so it
reaches the public page on **Publish**. On the page, one offered layout is a plain "Download CV" button; several open a
list with the default first. The route only serves offered layouts: a missing, unknown or not-offered `?template=` gets the
page's default.

All four follow the same ATS rules: one column; real, selectable text; standard section names (Summary, Experience,
Projects, Skills, Education); contact details in the body, not a header or footer; plain bullets; no photos, icons,
tables, text boxes or coloured backgrounds; words never split by hyphenation. No Dosinex furniture appears on a CV
(no drawing numbers or revision stamps).

- Layouts are data in `lib/cv-layouts.ts`; one renderer (`lib/cv-pdf.tsx`) draws them, so they cannot drift apart.
  To add a template, add its id in `content/cv-templates.ts` and a layout entry.
- What goes on the CV is `content/cv.ts`. Line breaks in an experience's Notes become separate bullets.
- Fonts are embedded (`lib/fonts`, see its README) so Yoruba letters (Ọ, ẹ, ṣ), ₦ and curly quotes print correctly.
  Emoji and scripts the fonts lack (for example CJK) are removed from the CV rather than printed as junk.
- Tests read each PDF back as text, the way an ATS would (`test/pdf-text.ts`).

## Project previews and covers

A project's picture comes from, in order: a photo the owner uploaded, the picture read from the project's website, a stock photo for
its category (`public/stock/projects`, labelled "Stock photo" on the card).

- Saving a project with a **Project website** link reads that site (`lib/site-preview.ts`): its Open Graph or Twitter picture,
  title and description. A site with no picture gets a screenshot of its first screen instead. An empty "What was done" is filled
  from the site's description. The result is stored on the project as `preview` (written by the server, never by the form).
- The picture is copied into Blob storage when `BLOB_READ_WRITE_TOKEN` is set, so a page never depends on someone else's server.
  Without Blob (local runs) the site's own https picture is linked and screenshots are skipped.
- Requests are made on a user-supplied URL, so each redirect hop is checked against private networks, with a 4 s timeout, a size
  cap, and HTML or raster images only. If a site can't be read, the project still saves and the dashboard says what to do.
- The screenshot service sees only the project's public URL. Swap it with `SCREENSHOT_URL_TEMPLATE`.
- Stock photos are credited in `apps/web/public/stock/CREDITS.md`.

## Tailor to a job

Dashboard → Tailor to a job: the owner gives a job link or pastes the description and an AI
proposes a headline, summary, skills, experience wording and ordering from what is already on their page. They review
and edit it, download a PDF, and may keep up to three versions (table `tailored_cvs`, migration `0004`; apply it with
`pnpm db:migrate` before deploying). A version is an overlay on the page, so it never copies or changes the page; only
"Use on my page" does, and the first use keeps the owner's own wording for "Restore".

Two engines write the same schema (`lib/tailor/ai.ts`): **Groq** (standard, everyone, free plan) and **Claude**
(accounts on the Pro plan). `pickEngine` in `content/tailor.ts` chooses; a Pro account without a Claude key falls back to
Groq. Caps (each fails closed because runs cost money or free allowance): 5 standard runs and 20 Claude runs per person per
rolling day (`TAILOR_ENGINES`), plus `GROQ_DAILY_LIMIT` standard runs a day across all accounts, because Groq's free
plan allows about 200,000 tokens a day. A plan is the `users.plan` column (migration `0005`; `free` by default). There is
no billing yet, so move an account to Pro by hand: `update users set plan = 'pro' where email = '...'`. Contact details,
private details, referees and photos are never sent to either provider.

## Admin console

`/admin` is the platform console. **Admins are separate accounts**, not members: their own table (`admins`, migration `0012`),
sign-in page (`/admin/login`), cookie and sessions. There is no sign-up. Being a member, or having once been in
`ADMIN_EMAILS`, gives no access.

- **Getting in:** an emailed invitation (works once, 24 hours) to choose a password, then an authenticator app and ten one-use
  backup codes. Sessions end after 8 hours, and at once when an admin is disabled. Risky actions ask for a fresh code.
- **Remembered browsers** (`admin_devices`, migration `0017`): after a correct code, a browser can skip the code for 30 days. The
  password is still asked for. A new password, disabling the admin or resetting their two-step sign-in forgets every browser.
- **Roles** (`packages/shared/src/admin.ts`, checked on the server for every page and action):

  | Role    | Can do                                                                                            |
  | ------- | ------------------------------------------------------------------------------------------------- |
  | Owner   | Everything, including the admin team, Admin history, plan changes, deleting accounts, System      |
  | Manager | Users, recruiters and assessments (view, suspend, close), remove content, enquiries, activity     |
  | Support | Find users and recruiters, sign them out everywhere, reset a user's AI allowance                  |
  | Finance | Payments (and checking one with Paystack), names and plans of users. Emails removed on the server |

  The last active Owner cannot be removed or given another role, even by two Owners at the same moment.

- **Admin history** (`admin_history`) keeps every admin sign-in and change. The database refuses edits and deletes.

**First Owner, once per environment:** set `ADMIN_ENCRYPTION_KEY`, apply the migrations, then run
`pnpm --filter @dosinex/web admin:owner --email <email> --name "<name>"` with that environment's settings. It prints a one-time
link. If an Owner loses both phone and backup codes, the same script with `--reset-two-step` lets them connect a new app.
Changing `ADMIN_ENCRYPTION_KEY` later makes every admin's authenticator and backup codes unreadable.

Pages: **Overview** (what needs attention, payments, newest users), **Users** and one account, **Content**, **Enquiries**,
**Recruiters** and one recruiter, **Assessments** and one assessment, **Payments**, **Team**, **Activity**, **Admin history** and **System**.

Accounts, pages and enquiries are read from Postgres; the **activity log** is in Upstash Redis (`activity:feed`, newest 2,000
events, and `activity:user:{slug}`, newest 200, both dropped after 90 days without a new event). It records sign-ups,
sign-ins, publishes, enquiries received, tailorings and every admin change with the admin who made it, never a password, a
message or an IP address (`lib/activity.ts`). Every admin Server Action in `app/(platform)/admin/actions.ts` calls
`requireAdmin` first, validates its input, then makes one audited change (`lib/admin.ts`). Deleting an account removes its rows
in one transaction and its Redis counters; files in Cloudinary stay.

The hiring side and payments live in `lib/admin-hiring.ts` and `lib/store/admin-hiring.ts`, which leave demo rows out. A suspended
recruiter (`recruiters.suspended_at`, migration `0013`) is stopped in `requireRecruiter`, so no recruiter page or action works.
Candidates' answers, recordings and camera pictures are never read there. **Check** asks the API to settle the
payment; an admin cannot mark a payment as paid.

## Marketing pages

`/`, `/product`, `/examples`, `/stories` and `/pricing` live in `app/(marketing)` and read their copy from `content/marketing.ts`.
Stories and quotes there are **samples** (marked as such on screen) until real ones replace them; set `sample: false` for a real one.

## Sign-in and accounts

Two ways in, both on `/login`:

- **Username (or email) and password**, the everyday way. Passwords are hashed with scrypt and stored under
  `cred:{email}`; `username:{name}` maps a username to its email. 8 attempts per account and 30 per IP per 15 minutes.
- **Email link**, for a first sign-in. Once signed in, **Settings → Sign-in** sets a password.

Recovery and safeguards:

- **Forgot password** (`/forgot-password` → `/reset-password?token=…`). The link is single-use, expires in an hour, and
  only the newest link works. Only a SHA-256 of the token is stored (`reset:{hash}`). The form answers identically
  whether or not the account exists, and does the work after responding, so neither the text nor the timing leaks
  who has an account. 3 requests per account and 10 per IP per hour.
- **Sign out everywhere.** A password change or reset bumps `session-epoch:{email}`; every session carries the epoch it
  was issued under and is rejected once it no longer matches. Changing your password in Settings keeps the current
  device signed in. Setting a first password does not sign anyone out. This costs one Redis read per signed-in request.
- **Notification.** Every change or reset emails the owner ("Your Dosinex password was changed") with a link back
  to `/forgot-password`.

Sessions are signed cookies (JWT), not database rows: Auth.js only supports password sign-in that way. The adapter
still stores users and email-link tokens under `auth:`.

### Seeding

Run from `apps/web` (`pnpm --filter @dosinex/web seed ...` from the root). Reads the Redis credentials in
`.env.local`, so check which database that points at before running anything.

| Command                                                                  | Does                                                        |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `pnpm seed --file seed/x.json --email a@b.com`                           | Write a page and link its slug to that sign-in email        |
| `pnpm seed --file seed/x.json --email a@b.com --username ada`            | ...and give the account a username and a generated password |
| `pnpm seed --credentials-only --slug idris-rasaq --username idris-rasaq` | Give an existing account a username and generated password  |
| `pnpm seed --credentials-only --slug idris-rasaq --reset-password`       | Replace an existing password                                |
| `pnpm seed --list`                                                       | Accounts and whether each has a password                    |

Add `--force` to overwrite an existing page. Generated passwords go to `.credentials.local` (git-ignored, owner-only)
and are never printed; set `SEED_PASSWORD` to choose one. Seed files: `seed/idris.json`, `seed/abdulrasaq.json`.

## Layout

Web (`apps/web/`):

```
app/(public)     landing, /[slug] profile and /[slug]/projects/[id] (ISR, purged on publish)
app/(admin)/preview  the signed-in engineer's draft, rendered like the public page
app/(auth)       /login, /onboarding
app/(admin)      /dashboard (CMS)
content/         Zod schemas: one definition per content type drives forms, validation and types
lib/             env, redis (keys), auth, session, site (draft/publish/views/leads), accounts
components/sp/   design-system components
components/public/ public page sections
components/cms/  dashboard components
styles/          tokens.css + sp.css (verbatim from the design system), app.css (layout)
```

Redis keys follow PRD §5.1. Auth.js adapter keys are stored under `auth:` so they never collide with the app's `user:{email}` records.
