# Decisions log

Decision | Choice | Why / who

## Revenue and discovery round (27 Nov 2026, branch `feat/revenue-and-discovery`)

Settled with defaults because the owner said "build it now". Each can be changed later.

| Decision | Choice | Why / who |
|---|---|---|
| How talent pays | One-off passes (7/30/90 days), no auto-renew | Paystack subscriptions are card-only; many Nigerian buyers pay by transfer/USSD. Passes work with every channel. |
| Plan reminders and paid notices | The daily job emails people before their plan ends, and each Owner gets an email when someone pays. A row in `billing_notices` is written before each email | Owner asked for both. A repeated webhook or a second run cannot send one twice |
| Talent prices | ₦1,500 / ₦3,000 / ₦7,500 | Local CV tools charge ₦500–₦1,500 per use; freelancers ₦3k–₦15k. Under ₦2,500 Paystack waives its ₦100 fee. **Proposal; test it.** |
| Recruiter price | ₦20,000 / 30 days after a 14-day trial | From the baseline (§15). **Proposal.** Team plans by email for now. |
| What Pro adds | 10 saved tailored CVs (free 3); 15 AI tailorings a day (free 5); Claude when its key works | Only things that exist. Old pricing copy promised a custom domain, insights and footer removal; removed. |
| Being found by recruiters | Opt-in per page, off by default | NDPA 2023: being searched by employers is a separate use from a public page. |
| What recruiters see | The public page minus email, phone, WhatsApp, private details, referees | Contact goes through Leads; the professional decides to reply. |
| Matching | Whole-word matching with stated evidence and listed gaps; no score shown | Baseline §11B: evidence-based, explainable. In memory up to 5,000 pages (`DISCOVERY_SCAN_MAX`). |
| Semantic search | Not yet | Not useful until there are many profiles; revisit past ~2,000 discoverable pages. |
| AI provider for sourcing | Groq (same key as tailoring); everything has a non-AI fallback | Cheapest; the product still works if AI is off or over its limit. |
| Recruiter limits | 60 AI runs and 25 messages per day | Cost control and anti-spam. Limiter fails closed. |
| Recruiter account | Separate table, same sign-in; one email is either a page owner or a recruiter | Simplest; a person who needs both uses two emails. |
| Demo | `is_demo` flag + reserved `demo-` address prefix; no password; no email, payments or indexing; daily reset 03:30 UTC | Rule book "Demo mode". Live code checks only the flag/prefix. |
| Migration number | 0007 (0006 is reserved for the separate-admin branch) | Both branches can ship in either order. |
| Paystack test key in production | Payments switched off and logged, site keeps running | **Deviation** from the rule book ("refuse to boot"): a typo in one key must not take every page down. A test key still can never take payments in production. |

## Site redesign (28 Nov 2026)

| Decision | Choice | Why / who asked |
| --- | --- | --- |
| Sign-in layout | Form on the right, photo panel on the left; the panel is hidden below 1024px so phones show only the form | Owner asked for the form on the right and no image on small screens |
| Demo accounts | Two plain buttons under the form ("As a professional", "As a recruiter"), after an "Explore Dosinex" divider, as in d-scims; no card | Owner asked for them below the form, side by side, without a card |
| Home, For hiring teams, Pricing | New design from the approved canvas; styles in `styles/home.css`, every class prefixed `hm-` and scoped under `.hm` | Owner approved the canvas; scoping keeps the app screens untouched |
| Photos | Eight Unsplash photos saved in `public/stock/people/` and credited in `public/stock/CREDITS.md` and the footer | Owner asked for relevant human pictures; saved locally so the site never depends on Unsplash being up |
| Example pages | Three made-up pages (civil engineer, accountant, analyst), each labelled "Example page" | Cards had to look populated; the labels keep them from reading as real testimonials |
| Featured strip on Home | Removed from Home; the Featured page and nav link remain | The approved canvas replaced it with the example pages |
| Footer | The first footer (call to action, brand blurb, five columns, legal bar, wordmark) on every public page; none on sign-in and sign-up | Owner asked for it to be compulsory on all pages except authentication |

## Assessments (28 Nov 2026)

Owner agreed to the five recommendations.

| Decision | Choice | Why / who |
| --- | --- | --- |
| First release | Phase A: objective questions, written answers, file tasks, document review, AI drafting and AI-suggested marking. Coding and design tasks in Phase B; camera and screen integrity, video answers and badges in Phase C | Owner chose the recommendation. Ships the most useful part for every profession first |
| Integrity | Standard by default (full screen, tab and paste detection, shuffling, server timer). Strict (camera, screen) opt-in in Phase C, after legal advice | Works on slow connections and with screen readers; camera data needs explicit NDPA consent |
| Detect, not prevent | Integrity is reported as a timeline; never an automatic fail | A browser cannot see a second device or person; claiming otherwise would mislead recruiters |
| Who can be invited | Anyone in the recruiter's role; the professional accepts or declines | Keeps consent with the professional; no cold tests to people who never heard from the recruiter |
| Pricing | Monthly allowance per plan plus per-candidate credits over it; free for professionals | Matches cost per candidate; keeps the free entry for professionals |
| Professional upsell | Practice tests and skill badges later (Phase C) | Badges need Dosinex-written, validated assessments first |
| AI role | Drafts, parses imports, suggests marks with quotes; recruiter confirms every mark and every send | Rule book §15 and baseline §12: recruiters own hiring decisions |
| Recruiter workspace | Roles with a fixed, recruiter-moved pipeline; replaces saved searches and shortlist | Assessments need somewhere to live; designed on the canvas and awaiting approval |

## Assessments, Phase A build (28 Nov 2026)

| Decision | Choice | Why |
| --- | --- | --- |
| Where files live | In Postgres (`assessment_files`, 4 MB a file), served only through a route that checks who is asking | Private by default with no new provider; volumes are small (10–50 candidates a month). Move to object storage if volumes grow |
| Recruiter account as the owner key | Every hiring row carries or reaches the recruiter's email; another account's id returns 404 | The app has one recruiter per account and no tenant table yet |
| Expiry and time-out | Worked out when read; an attempt past its deadline is finished (and auto-marked) the next time anyone looks | Rule book §7: no timers that can fail |
| AI fallbacks | Drafting falls back to a profession template; marking falls back to "no suggestion" | The product works with AI off or over its limit |
| Large text | Over 200 characters arriving at once is recorded as "large input" | Catches pasting by other means without blocking typing |
| One question per screen | Always, for now | "All on one page" was not built; the setting is hidden rather than shown and ignored |

## Recruiter workspace and Phase A gaps (28 Nov 2026)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Build what the canvas shows | Home, Find talent with profile panel, role pipeline with Move menu, Messages, states | Owner approved the design; "implement ALL" |
| Shortlist | Moved into a role called "Shortlist" on first open, one fixed id per recruiter so it is never made twice | Canvas guide: "Today's shortlist moves into a role called Shortlist" |
| Messages page | Built from the enquiries the recruiter sent (`leads` by sender email); no new table | One record of a message, not two |
| Reply rate | People messaged who are now Replied, Interviewing, Offer or Hired in any role | Replies reach the recruiter's own email, so the stage is the signal |
| New matches | The live search of each role's brief, minus people already in it; not "since yesterday" | Nothing stored; a daily re-run log would be a later addition |
| Sending a message | Moves Saved to Contacted in the recruiter's roles, with Undo that only reverts people still in Contacted | Canvas, confirm dialog |
| Reminder schedule | Daily job (Vercel free plan) | **Deviation:** the design says 24 hours before; daily runs may send up to a day early |
| Email dates | `formatWhen` in WAT ("27 Oct 2026, 9:12 AM WAT") | Rule book: dates only through a shared helper |
| Profile card in the sidebar | Not shown, though the canvas draws one | **Deviation:** owner asked to remove it on 28 Nov |
| Project photos in the profile panel | Not shown | Candidate projects carry no images yet |

## Recruiter workspace v2 and Phases B and C (29 Nov 2026, owner approved the canvas)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Build order | Slice 1 workspace (sidebar, Home, Assessments hub, Messages inbox, Notifications, Audit, Settings, Team view, Templates, Billing usage, profile); slice 2 team accounts; slice 3 Phase B; slice 4 Phase C | One slice at a time, each tested and committed |
| Status colours | Red needs you now, amber due soon, grey waiting or closed, green done, blue information; stage chips follow it | Owner: "use this rule across all pages" |
| Audit trail | Read from append-only tables (stage history, marks, invitations, submissions, sent messages); no new table | One record of each event, never edited |
| Notifications | Built from records; only the read mark is stored (`recruiters.notices_seen_at`, migration 0010, only moves forward) | Nothing to fall out of step |
| Team and accounts | Page shows the owner and the fixed role table now; invites, recruiter and reviewer seats ship in slice 2 with their own migration | Needs ownership by team, not by email, across every table |
| Code runner (Phase B) | Behind one `CodeRunner` port, off until configured; default self-hosted Piston | **Default set without owner input** (owner said build it now); change before turning on |
| 3D system design | The browser's own 3D engine (CSS 3D), as approved on the canvas; no new library | No new dependency to download or audit |
| Camera, screen and video files (Phase C) | Private storage behind the existing permission-checked file route, kept 90 days | **Default set without owner input**; legal review before Strict checks reach real candidates |

## Open questions

- Assessment answer and integrity retention: 12 months after the window closes (proposal).
- Per-candidate credit price for assessments (about ₦500) once AI and storage costs are measured.
- VAT: do invoices need a VAT line (and registration) before volume? Paystack's receipt is the only receipt today.
- Refund policy wording for passes (terms page).
- Recruiter licensing (Labour Act) before recruiters can message talent at scale — legal advice.
- Real price tests: run the pilot at the proposed prices and adjust.

## Rollout (when the owner says go)

0. Apply `0008_roles_assessments.sql`, `0009_assessment_message_reminder.sql` and `0010_recruiter_notices_seen.sql`
   to production Neon, in that order, before this branch deploys.

1. Apply `apps/web/db/migrations/0007_billing_recruiters_demo.sql` to production Neon. **Done 27 Nov 2026.**
2. In Vercel: `PAYSTACK_SECRET_KEY` (sk_live_…), `DEMO_ENABLED=true`, `CRON_SECRET`. **Done by the owner 27 Nov 2026.**
3. In Paystack: webhook URL `https://dosinex.com/api/paystack/webhook`.
4. Push the branch to `main` (Vercel deploys).
5. Do one real ₦1,500 purchase and confirm the pass appears; refund it from the Paystack dashboard if wanted.

## Monorepo and API (29 Nov 2026)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Layout | d-scims layout: pnpm + Turborepo, `apps/web`, `apps/api` (NestJS), `packages/shared` | Owner asked for the d-scims structure |
| Migration | Strangler: modules move from the web app to the API one at a time; the web keeps working at every step | A one-shot rewrite of ~40k lines would break the live site |
| Schema | Migration files moved to `packages/shared/migrations`; one runner, one `schema_migrations` table for both apps | One schema, no drift |
| First API module | Health and the hourly assessment reminder job (BullMQ) | Smallest slice that proves db, Redis, jobs and deploy |
| Web ↔ API | Not connected yet; the next slices move endpoints with an internal auth plan | Deviation: no screen uses the API yet, recorded until slice 2 |
| Region | Render Virginia, next to Neon us-east-1 | Latency |
| Redis | No Key Value created: the free one is taken (another product, Ohio). Jobs stay off until a Virginia Starter Key Value exists | Paid choice is the owner's |
| First deploy | `SKIP_MIGRATIONS=true`; 0008–0010 applied by hand after a Neon backup | Owner approves production schema changes |

## Sidebar and long assessments (29 Nov 2026)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Recruiter sidebar | Same dark indigo palette as the professional sidebar (stays dark in both themes); flex column so the tablet toggle no longer leaves gaps | Owner: recruiter sidebar "looks off", wants the coloured one |
| Question map | Filter (All · To do · Flagged), groups by section or blocks of ten with their own progress; same map as a bottom sheet on phones | Owner: 10+ questions got messy; phones had no way to jump |
| Flags | Kept on the device (localStorage), read after mount | A refresh should not lose a note to self; never sent to the recruiter |
| Submit check | Names the unanswered and flagged question numbers | Fewer accidental blank answers |
| Builder | From 6 questions, each folds to one line; outline grouped by section, numbers only on narrow screens | Same problem on the recruiter side |
| Demo | Backend engineering check has 12 questions in two sections | The demo must show every feature |

## Assessments Phase B and C (29 Nov 2026)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Where code runs | On the API only (`apps/api/src/runner`): JavaScript/TypeScript in QuickJS (WebAssembly, no host access, 32 MB, per-test deadline, fresh engine per test); Python in Pyodide inside a child process started with an empty environment, killed on timeout | Owner: all server logic on the backend; a sandbox that cannot reach secrets |
| Hidden tests | Never sent to the browser; run only on submit and on "Run tests again" | Fair marking |
| Code mark | Item points shared by test weight; runner down = left for a person, submit never fails | Side effects never fail the user's action |
| Recordings and stills | Browser uploads straight to the API with a 5-minute HMAC ticket (`packages/shared/src/tickets.ts`, its own audience); playback by 15-minute ticket | Vercel caps request/response bodies at ~4.5 MB |
| Strict checks | Camera and/or whole-screen share, one still every 2 minutes, no sound, deleted after 90 days (hourly BullMQ purge); stopping is recorded, never an automatic fail | Privacy by default; the recruiter decides |
| Transcripts | Browser SpeechRecognition while recording; Whisper on Groq replaces it when `GROQ_API_KEY` is set on the API | Free by default, better with a key |
| Snapshot notes | Claude (`claude-haiku-5-5`) notes "No one in view / More than one person / A phone is visible" only when `ANTHROPIC_API_KEY` is set on the API | Hints, not decisions |
| Several reviewers | `assessment_reviewers`; each reviewer's newest mark kept; owner's mark wins, else the average; red "Needs you · differ by N" when marks differ by ≥ 20% of the points and the owner has not marked since | Canvas C3 |
| Badges | "Skill checked" when an assessment names a skill, is fully marked and reaches the pass mark (60% when none); hidden until the person shows it | Consent first |
| Practice tests | Only computer-marked questions; private; never a badge | Honest signal |
| Deviation | Assessment storage still lives in the web app's stores (as before); only running code, media and transcription moved to the API in this phase. Moving the rest of assessments to the API stays on the backend-migration plan | Scope |
| Demo | Developer check under strict checks with two reviewers who differ; product design (prototype, critique pins, voice answer); a front-end check shared by a second demo recruiter; a passed check with a hidden badge; one practice attempt | Demo shows every feature |

## Start from your CV: reading real CV layouts (6 Dec 2026)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Problem | Users reported fields landing in the wrong boxes (a name in the location box); designed CVs (Canva, Photoshop) read badly or not at all | Owner, from user feedback |
| Layout | Each page is split into columns at a clear empty band and read column by column, the one with the biggest text first; letter-spaced words are joined; a name set in two big lines is joined | Two-column designs mixed the sidebar into the story |
| Rules | Name cleaned (titles, post-nominals, "SURNAME, First"); the location rule can never take the name or headline line; employer on the line above a role; contact details found in a sidebar | Each reproduced failure is a test (lib/cv-import/layouts.test.ts) |
| AI for text CVs | Groq sorts the text into fields after email, phone and links are taken out; shares Groq's daily allowance; rules alone when it is unavailable | Owner chose Groq + Claude |
| AI for picture-only CVs | Claude reads the PDF pages directly (the whole file, contact details included); 3 a day per account, failing closed | Owner chose Groq + Claude; paid call |
| Guardrails | Every AI value must be found in the CV's text or it is dropped; impossible values fall back to the rules (the name as location or headline, years that are not years, reversed years); boxes where AI and rules disagree are marked "Check this" | The AI sorts, never invents; the person reviews every box |
| Privacy | The upload screen says what is sent; privacy policy and FAQ updated | Owner chose "strip contacts and tell them" |

## Dosinex Recall: a separate product (23 Dec 2026)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Product | Interview practice and visible live help, sold on its own plan with the same Dosinex account | Owner |
| Code | `apps/recall-web`, `apps/recall-api`, `packages/recall` and its own database; talks to `apps/api` through a small internal API | Owner: must not break the current code base |
| Audio | `apps/recall-live` for live sessions and a separate worker for practice recordings | Owner: scale audio without scaling the whole app |
| Career memory | A prompt people run in their own AI first; one MCP server for Claude, Codex and ChatGPT later | Owner; the prompt works everywhere, MCP depends on plan and country |
| Not in memory | Help with unfamiliar questions is allowed, always labelled "Not in your memory or CV" and worded as what the person would do | Owner; keeps the person honest about experience they do not have |
| Record a video | A script near the camera that follows the voice, with a time limit and a short ending; the file stays on the device | Owner: for intro videos and explanations asked for in applications |
| Speech to text | An open-source model on the person's device, hosted service as backup | Owner wanted our own; it adds no cost per hour and keeps the sound private. Accents still to prove |
| Audience | Worldwide, private test first, own landing and pricing pages, managed from Dosinex admin | Owner |
| Speech, first version | One on-device engine with hint words and a hosted backup; accent training waits for recordings people choose to give | Owner approved: reach the market sooner |
| Dosinex CVs | A person can share their main CV and any saved tailored versions with Recall, or give a published page address | Owner: helps people start faster, and gives people a reason to use both products |
| Logo | DXR: the D from the Dosinex icon beside the joined X and R | Owner |
| Ways in | Website, installable app, and a browser extension opened with Alt+X | Owner: ready beside any page, like Loom. A desktop app only if testers need it |
| Order | Memory, practice, cue screen, extension, live listening, MCP, then payments and public sign-up | Owner asked for working features first |
| Address | Its own site at `recall.dosinex.com`, not a rewrite under `/recall` | Own sign-in cookie, headers and releases |
| Sign-in | Dosinex hands over a signed, one-minute, one-use token tied to the browser that asked | One account; a stolen or planted link does not work |
| Waiting jobs | A table in Recall's Postgres, no Redis | One less service for a private test; change if sorting ever queues up |
| Demo | Each visitor gets their own copy, deleted after a day | Visitors never see what others typed |
| No AI key | Built-in rules write questions, feedback and cues | The demo and tests never call or pay for an AI |
| AI answers | Checked against the person's words; an answer that is cut short is asked for once more, a refusal is not | Never adds an employer, a number or a result |
| Next.js | Recall pins its own version (16.4.6) | Each product updates on its own schedule |
| AI app sign-in | `oidc-provider`, with the official MCP SDK for `/mcp` | A maintained, certified library; it covers both ways these apps register. We write no sign-in protocol ourselves |
| Tokens for AI apps | Random and looked up on every call, not self-contained | Removing an app works at once, and only hashes are stored |
| Who may connect | Claude, ChatGPT, and apps on the person's own computer, by address | A stranger's site could otherwise show our approval page and collect the code. A new app needs its address added in `connect/apps.ts` |
| Name on the approval page | Claude and ChatGPT are named by where the answer goes, not by what the app says it is called | An app could call itself anything |
| Yes, every time | Connecting always asks, and the yes only counts in the browser that started | A planted link or a shared computer connects nothing |
| Direct connection switch | Off by default, and also off until both public addresses are set | Owner: off until approved. Without the addresses it could not work |
| Connected apps per person | 10 | Default chosen in the build; change `MAX_CONNECTIONS` |
| Pop-up windows | `/connect` and `/auth/callback` do not cut themselves off from the window that opened them | An AI app may wait for that window. Links out load a fresh page, so speaking still works |

Full plan: [recall.md](recall.md). Checklist: [recall-checklist.md](recall-checklist.md). Hosting: [recall-setup.md](recall-setup.md).

## Admin console: separate accounts and roles (22 Dec 2026)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Who is an admin | A separate account with its own table, sign-in, cookie and sessions; `ADMIN_EMAILS` and the member role no longer open anything | Owner: an overall admin plus sub-admins |
| Roles | Four fixed roles (Owner, Manager, Support, Finance), one capability list in the shared package | Simple to explain; no permission builder |
| Two-step sign-in | Required for every admin, with ten backup codes; an accepted code cannot be used again; risky actions ask for a new one | Admins can reach every account |
| How often the code is asked for | Once per browser every 30 days (ticked by default, can be unticked), then the password alone; the 8-hour session and the fresh code for risky actions stay | Owner: the code came up on every sign-in |
| Last Owner | Checked and changed in one statement with the Owner rows locked | Two Owners removing each other must leave one (raced 60 times on Postgres 17) |
| Admin history | Append-only in the database; written straight after a change to a member, not in the same transaction | Known limit: a crash between the two loses that entry |
| Finance and emails | Removed on the server from lists, payments and search | Hiding them on screen is not enough |
| Wrong passwords | Sign-in pauses for 15 minutes after repeated misses | Known limit: someone who knows an admin's email can cause the pause |
| Demo | The admin console is left out of the public demo | Owner approved; it would show how the platform is run |
| Order | 1 secure access, 2 plans and feature switches, 3 payments and recruiter reviews, 4 alerts; referrals stay in the backlog | Owner |
| Coverage | Recruiters, assessments, payments, and a user's tests, badges and payments added to the console | Owner: every feature on the platform must be in the admin |
| Private answers | Admins see questions, status, scores and warnings, never a candidate's answers, recordings or camera pictures | Default: those were shared with the recruiter only. Owner may change it |
| Payments | An admin can ask Paystack again, but never set a status or refund from the console | Only a verified answer may turn a plan on; refunds stay in Paystack |
| Suspended recruiter | Cannot use any recruiter page or action; assessments already sent stay open unless closed | Default: candidates should not lose an attempt |
| Free days | 7, 14, 30 or 90, added after the access that is left; Owner with a fresh code | Same rule as giving Pro |
| Deviation | Admin accounts live in the web app's stores, not the API | Same place as the rest of the console until the backend migration reaches it |
| Email design | The frame, button and colours live in `packages/shared/src/email-layout.ts`; the three hiring emails now use them | The API sends reminders too, so one copy keeps every email the same |
| Bot check | On all 13 sign-in, sign-up, password, onboarding and admin access forms; each token must name its own form and this site | Owner asked for it on every authentication screen |
| Loading and entrances | One set of shimmer placeholders (`components/ui/Skeleton.tsx`) and one timing (`styles/motion.css`, 340 ms, items 45 ms apart); off for reduced motion | Owner: about 300 ms or a little above, "that touch of premium" |
| Admin look | Flat accent, one radius, whole rows open, the invite button only where the team is | Owner: tidy the admin screens and make them top notch |

## Dosinex Recall in the admin dashboard (2026-12-23)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Place | The same dashboard and the same admin sign-in, with a Dosinex and Recall switch above the menu | Owner approved the design |
| Contract | `apps/web` imports `@dosinex/recall/admin`; recall-api serves `/v1/admin/*` to a signed one-minute token | One shape for both sides; Recall keeps its own database |
| Who may come in | The `people` table. `RECALL_TESTERS` only adds the first people at start-up | Owner manages access without a new release |
| Asking for access | Someone who is turned away can ask, and shows as waiting for an admin | No email is sent; the admin tells them |
| Privacy | Admins see counts, never memory, answers or cues | Same rule as private answers in Dosinex |
| Claude cost | Counted per day, task and person in millionths of a dollar, from the tokens Claude reports. An answer that could not be read is not counted | A small answer must not round to nothing |
| Monthly limit | At the limit Recall uses its own simple questions and feedback until the 1st | Practice never stops. Calls already running can pass the limit slightly |
| Switches | The API refuses what is off; the screens say it is paused. Saved work stays readable. The demo is not affected, apart from its own switch | Hiding a button is never the check |
| Closing an account | An invitation stays without the name; every other record of the person goes | The invitation belongs to the admin who gave it |
| Roles | Owner all; manager access and help; support help; finance cost, with names but no emails | Follows the existing role rules |
| Income | Not shown until passes are on sale | No invented figures |
| Public pages | `/` and `/pricing` are the landing pages and `/sign-in` is the way in. Someone already signed in goes straight to the app | Owner asked for its own landing page |
| Sample quotes | Shown with a "Sample" label on staging, never when `DOSINEX_URL` is dosinex.com | No invented testimonials |
| Prices on the pages | Read from the admin settings, kept for five minutes, with the shipped prices while the API wakes up | One place to change a price |
| Recall home | Uses the whole width. Shows stories with cues, the story parts answers cover, a progress line, practice days and recent answers, all from the person's own records | Owner asked for a fuller dashboard, with two reference designs |
| Progress line | Counts finished practices only, up to twelve | One weak answer in a practice still open made the line fall |
| Side menu | Grouped, with the number of items to check. On a laptop it folds to icons and the choice is kept on that device; on a tablet and phone it opens over the page | Owner asked for it to follow the Dosinex menu |
| Listening | Online with ElevenLabs Scribe v3 Live for signed-in people, with the job's and CV's names sent along. The device's own listener stays for the demo and as the fallback | Owner found recognition of accents poor and the first download too slow |
| Voice key | The browser gets an address with a token that works once and ends after ten minutes. The key stays on the API | A key in a browser is a public key |
| Sound | Goes from the browser to ElevenLabs and is not kept by Recall. The practice screen says so before the microphone is used | Changes the earlier rule that sound never leaves the device; that rule still holds in the demo |
| Recall sign-up and sign-in | On Recall's own pages, with the Dosinex email and password. recall-web asks recall-api, which asks dosinex-api over the signed link; the answer is the same one-use pass as "Continue with Dosinex" | Owner asked for it. One account for both products, and who may come in is still decided in one place. Recall never stores or logs a password |
| Guessing passwords | 8 tries an account and 30 an address in 15 minutes; 10 new accounts an address in an hour. Only hashes are kept, for an hour | Counted in the database, so restarts and a second server do not reset it |
| Known limits of sign-up | The email is not verified, and when the terms were agreed to is not stored | Same as Dosinex today; do both together |
| Live call help | On the web app, for interviews and any other call. A browser tab gives the other side's sound and the microphone gives the person's; otherwise one microphone hears the room | Owner asked for it now. No extension is needed for calls in a browser tab. Built before its screens were approved, on the owner's word; staging is where they are approved |
| When help appears | A cheap check in the browser spots a likely question, then the AI decides whether it was one. "Help me now" always answers | The AI is asked only when something may have been asked, which keeps an hour affordable |
| What help may say | From kept items only, with new numbers and names dropped. Without a fitting item it is marked "Not in your memory or CV" and never claims the person did something | RCL-4 and RCL-10 |
| Words for a question outside their history | Practice and live calls give a full answer to say, under the "Not in your memory or CV" tag. Written with the questions (`questions.say`, migration 0011). Only a sentence that claims experience is dropped by `guard.ts`, never the whole answer, and well-known figures are allowed. The answer does not say "I have not done this" | Owner: the tag must not get in the way of the answer; how to present it is up to the person |
| Speed of live help | The speech service decides when someone has finished (`turn_prediction`, 1.2 s of silence at most) and help starts 0.3 s later, was 0.9 s. Points and sentences show one by one as they are written. The log keeps the waiting time only | Owner: consider the speed of the response |
| What is kept of a call | The questions, the help and the remarks. Not the sound, and not what was said | Other people are on the call |
| Sound and screens | The person confirms help is allowed before every call. Nothing hides Recall from a shared screen, the small window included | RCL-11 and the owner's decision |
| Live call limits | 8 calls a person a day (admin can change it), and 50 helps for each | A stop for anything that runs away. Paid live hours come with the passes |
| Passes | Bought in Recall, charged in naira by Dosinex's one Paystack account. Dollar prices are a guide. Recall asks Dosinex over the signed link and never holds the Paystack key | One account and one webhook to look after |
| When a pass starts | Only after Paystack confirms the exact amount, once for each reference. Buying again adds days and hours to the pass | A repeated or late message from Paystack cannot give two passes |
| Live time | Counted while the call screen is open, and never faster than the clock. A pass that ends during a call still covers that call | Nobody is cut off in the middle of an interview |
| Without a pass | Two practices and the sample call. Memory, stories and cues stay open | People see their own work on the screen before they pay |
| Selling | The "Selling passes" switch in the admin, off at first. While it is off nothing is counted | Released before the first test payment |
| Home | Leads with the next call, what help looks like and the questions with no story. Practice figures moved to the Practice page | Owner chose design A: Recall sells live calls |
| Figure on Home | "Time on calls" in place of the drawn "Time to first reminder" | The speed of a reminder is not measured, so it is not shown |
| Calls ahead | Written down with a time. Interviews get eight likely questions; other calls get none. A pass is used when the call starts, not when it is written down | A guess about a client meeting would be noise |
| A name in a question | The simple rules (used in the demo and when the AI is off) offer a story for "Have you used Kafka?" only when the story mentions Kafka | The wrong reminder is worse than none |
| When sound stops arriving | Listening asks for no speaker, and starts again by itself after three quiet seconds, four times at most. Then the person is told | A broken or unplugged sound device used to leave "Listening" on the screen with nothing heard |
| Waiting list | Its own admin page with a number in the menu and in "Needs attention". Signing up while Recall is a private test puts the person on it at once | Owner could not find who had signed up; every feature is managed from the admin |
| Videos kept online | Only when the person presses "Keep online", one video at a time. Private Cloudflare R2 storage, one bucket for staging and one for live. The browser sends and fetches the file with signed addresses that expire (15 minutes to send, an hour to watch), so files never pass through our servers | RCL-12 still holds: nothing leaves the device unless asked. Dosinex pictures stay on Cloudinary |
| Limits on online videos | 150 MB a video, 20 a person to start with; admins change the number, switch it off or delete someone's. Comes with a pass while passes are on sale. A pass that ends deletes nothing | Everything is managed from the admin |
| Deleting online videos | A database trigger lists every file whose record is gone, and a job deletes the file and tries again until it works | However a record goes, including a closed account, its file goes too |
| Online videos in the demo | The demo says what a real account adds and keeps videos on the device | The demo reaches nothing outside |
| Saved videos | Kept by the browser on the person's device, apart for each account. Download or share is the only way out | RCL-12. No storage bill and nobody else's server. The cost: clearing the browser or changing device loses them, and the page says so |
| Doing a part again | Each stop makes a piece; going back cuts the last piece to where the part began. Pieces are joined on the device with Mediabunny (MPL-2.0), copying sound and picture without making them again | Fast on a phone, no loss of quality, and the file gets a proper length, which browsers leave out |
| Following the voice | The listener on the device only, never the paid one. Until it is ready, or on an iPhone, the script keeps a steady pace | RCL-12 and RCL-13. An iPhone gives the microphone to one listener at a time |
| Script on screen | The whole script at reading size; words turn yellow as they are said; it always glides at the reader's own speed and the voice only corrects it (`lib/glide.ts`). Next, the space bar and a tap on any word move it by hand | Owner: colour the words, no box, normal size, slow scrolling, never wait for it, and a Next button |
| Video backgrounds | Soft blur, four rooms and two studio walls, chosen before recording. The person is found on the device (MediaPipe selfie segmentation, Apache 2.0, served by us). If it stops while recording, recording pauses, so nobody's room is filmed unknowingly. Admin switch "Video backgrounds" | Owner asked for several that look professional |
| Where the rooms come from | Our own small models of rooms, made by `scripts/backdrops.mjs` | No photo licences to keep track of |
| When the background breaks | It starts again by itself once, holding the last picture so the real room is never shown. A second failure within 20 seconds turns it off and says so | Seen in a test with a busy graphics chip |
| Hearing a call on speaker | The microphone is opened without echo or noise removal, because those take out the other side's voice coming from the speakers | Owner found that only their own voice was heard |
| Hearing an app on the computer | The browser shares the whole screen with its sound; only the sound is used. Where the browser has no such switch, it says to use the speaker | Works with headphones |
| Sample call | The interviewer speaks, in the natural voice when the account has it, otherwise the browser's. The person's answers are only written | Owner could not hear the interviewer |
| Speed | The page frame shows before the server answers; pages seen in the last 3 minutes come back at once and every action clears them; the main pages are fetched ahead; the landing page is kept at the edge; opening or returning to Recall wakes the server | Owner: it must be very fast. The free API host sleeps when quiet, which only a paid plan ends |
| Recorder and passes | Part of a pass once passes are on sale. Saved videos open without one | The pricing page already promised it that way |
| Installed app | A service worker keeps one offline page and the opening scene, and nothing else | Stories must never stay on a shared phone |
| Reading out | Questions are read in a natural voice, by themselves, until the person turns it off | Closer to a real interview |
| Feedback | Shown piece by piece while it is written; every piece goes through the same checks as the whole | Owner asked for faster notes |
| Stronger answer | Feedback includes a better way to say the same answer, from the person's own facts, with gaps such as [the result] for what is missing | Never puts words or figures in their mouth |
| Voice allowance | Twice the daily answer limit for each person; beyond it the device takes over. The provider's own plan limit caps the money, not the monthly Claude limit | Two separate accounts and bills |
| Migration numbers | 0005 is applied before 0003 and 0004, which come with the AI app connection. They touch different tables | Each file is applied once by name, whatever the order |

## Dosinex Recall browser extension (2026-12-23)

| Decision | Choice | Why / who |
| --- | --- | --- |
| Signing in | Recall's own page asks for approval. A one-use code goes back to the extension, which swaps it for a token with a secret only it has (OAuth code with PKCE) | No password in the extension. A short code to type was the alternative, but someone could be talked into approving a stranger's |
| What the token opens | Reading cues and ending itself. Sessions do not open its two addresses, and it opens no others | The least that works |
| How long | 30 days, one day for the demo, at most ten browsers | Same as a Recall session |
| Reaching the API | Through two addresses on recall-web, which pass the request on | The API answers only our web server, and the extension then needs no permission to any site |
| Permissions | `sidePanel`, `storage`, `identity`, `activeTab` | Owner: the fewest, and never every site |
| Which site | Known only after Recall is opened on that tab. Moving to another site closes the cues until it is opened there | The price of not asking for access to every site. When unsure, cues stay closed |
| Pages that are not websites | Asked each time the panel opens | There is no site to remember, and the interview may be in another app |
| Sharing my screen | Closes cues in every window until the person says they have stopped. Nothing hides the panel from a shared screen | Owner dropped hiding |
| Offline | Cues stay in the open panel only and are never saved to the computer | Private stories should not be left behind on a shared computer |
| Switch | "Browser extension", off by default. It applies to the demo too, unlike the other switches | Default: nobody is shown it before the owner opens it. Listing and disconnecting always work |
| Removing or signing out a person in admin | Also ends their extensions | "Sign out everywhere" must mean it |
| Fixed id for the unpacked build | A public key in the manifest; its private half was thrown away | Recall can tell our extension from others. A store build leaves it out |
| Landing page | Still says "Coming later" | Owner |

## Recall emails (24 Dec 2026)

Welcome, receipt, and "your pass ends soon".

| Decision | Choice | Why / who |
|---|---|---|
| Who sends | Recall decides who is due and keeps the record. The Dosinex API writes the words and sends | One email key and one sending address, already set up there |
| What Recall may ask for | Three kinds, with figures and dates only, to someone with a Dosinex account | It cannot be used to send anything else to anyone else |
| When they are written | In the same transaction as the sign-in or the payment, and sent after it is saved | A failed email never undoes a payment, and a crash loses none |
| No answer from the email service | Asked again with the same id for 20 hours, then shown to the admin as "may have arrived" | The service takes an id once a day, so nobody gets two |
| Ending reminder | Three days before for 30 and 90 days, one day before for 7 days, none for a 1-day pass, whose receipt has just arrived | Default. Buying more time moves it |
| Who gets none | The demo, people let in for free (no reminder), accounts older than 30 days (no welcome), and nobody to remind while passes are not on sale | Nothing useful to tell them |
| Times in emails | UTC, and named as such | People use Recall from anywhere, and an email cannot know their time zone |
| Admin | Recall, Emails: every email, why one failed, and Send again. A switch, "Emails to people", stops them all. Failures count in the menu and in Needs attention | Owner: everything is managed from the admin |

## Dosinex and Recall as apps

How an installed app opens, and who is invited to get it. The rules are in `packages/recall/src/install.ts`, used by both.

| Decision | Choice | Why / who |
|---|---|---|
| Opening scenes | Floating files for Dosinex, people on a call around the logo for Recall. The logo's pieces slide together | Owner chose from the design page |
| When it shows | Only when the installed app is opened fresh. About two seconds, and a tap or a key ends it | It must never slow anyone down. The page loads behind it |
| How it is made | Two small SVG files with their own motion, drawn as a background from the style sheet | Nothing is added to the page or to normal web visits, and it works offline |
| First picture | The logo stands whole, then its pieces part and slide back | The phone shows a still logo before any app starts, so the two join up |
| Motion switched off | A still picture for under a second | House rule |
| Invitation | From the first visit, on the landing pages and inside. An Android phone whose browser has not offered the one-tap way after 4 seconds gets the two steps. Never during a call, a practice, a recording, an assessment or a payment, and never on a person's own page | Owner, 25 Dec: waiting for a second visit meant it was never seen. A person's page is theirs, not an advert |
| Phone bar in Recall | It floats, with Live raised in the middle, and holds Home, Practice, Live, Memory and More. Cues moved under More. "Get app" is in the bar at the top until the device has it | Owner, 25 Dec: the old bar was too blunt and the app was hard to find |
| "Not now" | Quiet for 14 days. The second one is the last. "Get the app" stays in the menu and the footer | Owner |
| Counting | Each device once, the first time it opens the app from its icon: a random id, the kind of device and the time | An iPhone never says it installed something, so opening is the only fair count. It says nothing about the person |
| Admin | A switch for the invitation in each product's settings, and the count on both overviews | Owner: everything is managed from the admin |

To change a scene or the logo: edit `apps/recall-web/scripts/opening.mjs`, run it from `apps/recall-web`, then raise the cache
name in both `public/sw.js` files.

## Google Analytics and the Visitors page (25 December 2026)

| Decision | Choice | Why |
| --- | --- | --- |
| Properties | One for Dosinex (`G-6M8D0SQMXD`), one for Recall (`G-70GBRPK166`), ids in `packages/recall/src/track.ts` | Owner. They are two products |
| Consent | Nothing loads from Google until the person taps Accept. No thanks is the same size, and the answer can be changed in the footer. Everyone is asked again | The old policy said there were no analytics. So only people who accept are counted |
| What is counted | Everything Google measures by itself: page views, scrolls, links out, site search, forms, video, downloads. The code adds `sign_up` and `purchase` | Owner: "I want it to capture everything" |
| Page views | Google's tag sends them, also when the page changes without a reload. The code must not send its own | They would count twice |
| Left out | Admin, assessments, password reset, sign-in and connection pages. No advertising signals | Their addresses can hold private codes |
| Links out | The full address is sent, so a WhatsApp link holds the number it opens. The privacy policy says so | Needed to see which links are followed |
| Visitors page | `GET /v1/admin/visitors` reads Google with a read-only service account, keeps an answer 5 minutes, and is for the Owner and Managers. No key, a refused key and no answer each say so | Owner wants the figures in the dashboard |

Tested against stand-ins for Google, not the live reports. After the key is set, open Visitors for each product once and compare it
with Google Analytics.

## Search engines (25 December 2026)

| Decision | Choice | Why |
| --- | --- | --- |
| Recall on Google | The front page and pricing may be listed. Every other page says "do not list" | Owner, 25 Dec. The private test is over. The other pages belong to one person |
| Test addresses | Every address except `recall.dosinex.com` sends `X-Robots-Tag: noindex` | Staging must not appear beside the real site |
| Titles, descriptions, canonical address, share picture | One helper, `listed()` in `apps/recall-web/lib/site.ts`. A test fails when a listed page is missing from the sitemap | So the page, the sitemap and the link preview never disagree |
| Google Search Console | One "Domain" property for `dosinex.com`, proved with a DNS record in Cloudflare | It covers Recall and every `name.dosinex.com` page at once |

## Recall: the call as a chat, and screenshots (25 December 2026)

| Decision | Choice | Why |
| --- | --- | --- |
| Layout | The other side on the left, the person on the right, with sound rings from the corner of whoever speaks | Owner approved the mock-up |
| Controls | Help me now, Screenshot, Pause, Float and End in one bar at the bottom centre. On a phone it takes the place of the menu while on a call | Owner: "like a real interview chat" |
| Telling voices apart on speaker | The listening service labels voices (`diarize=true`). Whose is whose comes from who asks the questions (at first also from a sentence said before the call, taken out the same day). Swap sides and "Who said this?" correct it | A label is only a number, and starts afresh on every connection |
| Without voice labels | The call is heard as before, with no sides | Hearing the call matters more than knowing who spoke |
| Screenshot | One press takes it and sends it. The browser asks once which screen, then the same one is used for the call. A phone takes a photo | Owner: no pasting |
| The picture | Made smaller in the browser (1920 px, JPG), read once by Claude, never stored. A failed one waits in the page to be sent again | Same promise as for the sound |
| Its answer | Marked "From your screenshot", with code when asked for. It never counts as a gap in someone's memory | It is not about their experience |
| No AI | The screenshot says it could not be read. Only the sample exercise has a ready answer | A guess would be worse than nothing |
| Shortcuts | Alt or Option with S, A, P, W, C. They go by the place of the key and can be turned off | A page hears keys only while it or its floating window is in front. Keys that work everywhere need the extension or a desktop app |
| Over other apps | The floating window (Chrome and Edge on a computer). A page cannot leave itself out of a shared whole screen | A switch for that needs a desktop app. Open question for the owner |
| Admin | "Screenshots on a call" in Recall's features | Everything is managed from the admin |

Tested with stand-ins for the listening service and for Claude, and with Chrome really capturing another tab. Not tested: two real people on one
speaker, a real screenshot answered by live Claude, and a real phone.

## Plan names, tags and receipts (25 December 2026)

| Decision | Choice | Why |
| --- | --- | --- |
| Names | Starter (7 days), Plus (30), Elite (90) | Owner, 25 Dec. The landing page shows the same names and prices as the Plan page |
| Tag | A metal coin: bronze, silver, gold, with a ring that runs down | Owner asked for something realistic and useful. It says the plan and the time left, and goes when the plan ends |
| Two plans at once | The tag shows the longer one | A bigger plan should show the moment it is bought |
| Receipt numbers | One series for professionals and recruiters, given in the settling statement | No gaps, even when the webhook and the return page arrive together |
| Landing and pricing | One switch between Professionals and Recruiters; the cards change over | Owner, 25 Dec, instead of two lists on one page. What each plan includes is still to be reviewed |
| VAT | Not mentioned on receipts | Dosinex does not charge it yet |
| Demo | The demo professional is on Plus, but its AI stays on the free engine | Anyone can step into the demo, and the paid engine costs money |

## Recall: one press to start listening (25 December 2026)

| Decision | Choice | Why |
| --- | --- | --- |
| Starting on a computer | One button, Start listening. The browser's own question offers tabs, windows and screens together | Owner: steps that can be automatic should be. The two cards led to the same question |
| Starting on a phone | By itself when the call screen opens, since there is only the microphone | Nothing to choose |
| What cannot be automatic | Picking what to share. Browsers ask every time and no page may choose | A rule of the browser |
| A call on another device | "My call is on speaker". The next call then starts that way by itself, until a call is shared again | Recall cannot know where a call is |
| Shared without sound, or the service is away | Carries on through the microphone and says to use the speaker, with Share it again. Saying no to that keeps the microphone | Starting over during an interview is the worst moment |
| Opening a call again later | Never starts by itself, nor does the listener that needs a large download | Listening must follow a press made for it |
| Voice check before the call | Taken out. The first lines may land on the wrong side until someone asks a question; Swap sides stays | One step less before an interview |
| Where the sound goes | Said on the form, before the call screen opens | On a phone listening starts at once |
| A screenshot after sharing stopped | Asks for the screen again | The last picture would be old |
