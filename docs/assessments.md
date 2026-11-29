# Assessments (feature spec)

Status: **Phase A built on branch `feat/redesign-and-purge` (28 Nov 2026), not yet deployed.** Migration `0008_roles_assessments.sql` must be applied before the code ships. See "What is verified" and "Not built yet" at the end.
Requirement IDs (ASM-…) are used in tests and in the implementation status once code ships.

## Why

Recruiters on Dosinex find people by evidence on their pages. An assessment adds evidence the recruiter chose: a
short test, a written task, a file to prepare, a document to review, and later a coding challenge or a design task.
It turns "this page looks right" into "this person showed it". It is also the strongest reason for a hiring team to
pay, because it saves them the most time.

Dosinex is still not an applicant tracker. An assessment is one step in a role's pipeline. The recruiter decides who
gets it, reads the results and decides what happens next. AI drafts and suggests; it never decides.

## Where it lives

- **Recruiter:** inside a role (see [recruiter-workspace.md](recruiter-workspace.md)). A role has a pipeline (Saved,
  Contacted, Replied, Interviewing, Offer, then Hired or Not a fit) and an **Assessments** tab.
- **Professional:** an **Assessments** card on their dashboard and an email with a private link. Taking one is free.

## The flow

1. **Build.** Start from a profession template or let AI draft one from the role's brief. Edit everything.
2. **Schedule.** Pick people in the role, set an open window (from–to, shown in WAT), a time limit, the integrity
   level, and a reminder. Send.
3. **Accept.** The professional sees who is asking, for which role, how long it takes, what is monitored, and the
   deadline. They accept or decline. Declining is never held against them in the product.
4. **Take.** Rules screen, then the test. Answers save as they go; a dropped connection resumes where it stopped while
   the server timer keeps running.
5. **Mark.** Objective answers are marked automatically. AI suggests marks for written, file and document-review
   answers against the recruiter's scoring guide, quoting the part of the answer it relied on. The recruiter confirms
   or changes each AI mark.
6. **Decide.** A results table per assessment; a review screen per person; compare; move people in the pipeline.
   Optional written feedback to the professional.

## Phase A requirements

| ID | Requirement |
|---|---|
| ASM-01 | A recruiter creates an assessment inside a role: title, instructions, sections, time limit, pass mark (optional). |
| ASM-02 | Question types: single choice, multiple choice, true/false, fill in the gap, number answer, short answer, long answer, file task, document review. |
| ASM-03 | Each question has points; objective types have an answer key; open types have a scoring guide (criteria with points). |
| ASM-04 | **AI draft:** from the role's brief, AI proposes sections, questions, answer keys, scoring guides and a time limit. The recruiter reviews every item before it can be sent. Labelled "Drafted by AI". |
| ASM-05 | **Import:** paste questions as text or upload a CSV; AI parses them into items for review. |
| ASM-06 | Profession templates: accountant, civil engineer, nurse, teacher, sales, administrator, plus "general". Templates are starting points, fully editable. |
| ASM-07 | Schedule: select people already in the role; open window; time limit; integrity level (Phase A: Standard only); one reminder 24 hours before the window closes. |
| ASM-08 | Professional invite by email and on the dashboard; accept or decline; the deadline is always visible. |
| ASM-09 | Take page: one question per screen or all on one page (recruiter's choice); progress; server-held timer; autosave; resume after a dropped connection; submit with a confirm dialog. |
| ASM-19 | **Device check before the timer starts:** connection test (speed and delay), battery level and charging state where the browser shares it (otherwise a plug-in reminder), full-screen support, and a checklist to close other tabs and apps and silence notifications. Weak connection or battery under 50% and not charging are shown as "fix before you start", never as a block. |
| ASM-20 | **Live checks during the test:** a status column (connection, battery, full screen, integrity so far); a banner when the connection is weak (answers keep saving on the device), when battery falls under 15%, and when full screen is left. |
| ASM-21 | **Foul-play alert:** when the person switches away from the window, leaves full screen or tries to paste, a blocking alert says exactly what happened, when, on which question, that the timer kept running, and how many times it has been recorded. On the third time the recruiter is told straight away. Still never an automatic fail; the person can add a note after submitting. |
| ASM-10 | **Standard integrity:** full screen requested; leaving the tab or window, exiting full screen, paste and large sudden text are recorded with time; paste is blocked in answer boxes; questions and options shuffled; optional question pool (draw N of M). |
| ASM-11 | Integrity report per person: a timeline of events in plain words. Never an automatic fail. Shown to the recruiter, and the professional is told before starting exactly what is recorded. |
| ASM-12 | Automatic marking of objective items; AI-suggested marks for open items with quotes and a confidence level; recruiter confirms. Totals use confirmed marks only. |
| ASM-13 | Results table: status (invited, accepted, declined, in progress, submitted, expired), score, time taken, integrity notes, marking left to do. Search, filters, sort, pagination. |
| ASM-14 | Review screen: each answer beside its key or guide, the AI suggestion and quote, the recruiter's mark and comment; next/previous person. |
| ASM-15 | From results, move people in the pipeline (single or several); optional feedback message to the professional. |
| ASM-16 | Recruiter can extend a person's deadline or time (accommodation), with the reason kept. |
| ASM-17 | Allowances per plan (see Pricing); the builder says how many candidates are left this month before sending. |
| ASM-18 | Demo: the demo recruiter has one assessment with submitted, in-progress and expired attempts; the demo professional has one invitation. Nothing is emailed. |

## Later phases (agreed order)

- **Phase B:** coding challenges (in-browser editor, languages, visible and hidden tests, sandboxed runner such as
  Judge0 or Piston, AI code review); design tasks (brief, upload or Figma link, on-image critique); a template library.
- **Phase C:** Strict integrity (webcam snapshots and screen sharing with explicit consent, AI flags for a missing or
  extra face); recorded video or voice answers with transcripts; "skill checked" badges from Dosinex-written
  assessments; practice tests in the Pro pass; several reviewers per team.

## AI rules for this feature

- AI drafts assessments, parses imports, suggests marks and summarises. It never sends, never marks without the
  recruiter confirming, never moves anyone, never rejects anyone.
- Suggested marks quote the answer text they rely on; low confidence is shown as such.
- Inputs to the model: the role brief, the questions, the scoring guide and the answer. Never the professional's
  contact details, identity numbers or integrity timeline.
- A daily AI limit per recruiter account, counted in the database. When it is reached, marking by hand still works.
- AI-written questions are checked for leading or biased wording before they are shown, and the recruiter can always
  edit them.

## Integrity: what we can and cannot do

We **detect and report**; we do not claim to prevent. We cannot see or close other tabs: we ask the person to close them before starting and detect when the window loses focus. Battery level is only available in some browsers (Chromium); elsewhere we show a reminder instead. A browser cannot see a second phone, another person in the room
or an AI tool on another device. Standard integrity is light enough for slow connections and works with screen
readers. Strict integrity (Phase C) needs explicit consent for camera and screen data under the NDPA 2023 and a
retention limit; it will not be built before legal advice.

## Privacy

- The professional chooses whether to accept. Their answers are visible only to the recruiter's account.
- Uploaded files go to private storage behind short-lived signed links.
- Integrity events and answers are kept for 12 months after the window closes, then deleted (proposal; confirm).
- An assessment and its answers are evidence: append-only; a recruiter's mark change is a new entry, not an edit.

## Pricing (proposal, to be validated)

| Plan | Assessments |
|---|---|
| Recruiter free trial | 1 assessment, up to 5 candidates |
| Recruiter, ₦20,000 a month | Up to 10 candidates a month |
| Business, from ₦50,000 a month | Up to 50 candidates a month; Phase B and C task types |
| Credits (when needed) | A per-candidate charge for candidates over the allowance; about ₦500, to be costed |

Taking an assessment is always free for professionals.

## Data (sketch, settled at build time)

`roles`, `role_members` (person, stage, history), `assessments`, `assessment_items`, `assessment_invites` (person,
window, status, accommodation), `attempts`, `answers`, `marks` (append-only, by AI or recruiter), `integrity_events`.
Every table carries the recruiter account id and every query is scoped to it; another account's id returns 404.

## Tests to ship with Phase A

Marking per type; timer and window edges (start late, expire mid-attempt, resume); duplicate submit; another account's
assessment returns 404; a professional cannot see other people's answers; paste blocked and recorded; AI mark never
counts until confirmed; allowance reached; demo isolation (no email, demo only sees demo); phone-width browser smoke.

## Where it lives in the code

| Part | Files |
|---|---|
| Rules (marking, deadlines, expiry, allowance, events) | `content/assessments.ts`, tests in `content/assessments.test.ts` |
| Templates and plain import | `content/assessment-templates.ts` |
| Data | `packages/shared/migrations/0008_roles_assessments.sql`, `lib/store/hiring.ts`, tests in `lib/store/hiring.test.ts` |
| Rules that need several stores, AI or email | `lib/hiring.ts`, `lib/assessment-ai.ts` |
| Recruiter screens | `app/(recruit)/recruit/roles`, `assessments`, `review`; actions in `hiring-actions.ts` |
| Professional screens | `app/(admin)/dashboard/assessments`, `app/(assess)/assess/[id]`; actions in `app/(assess)/assess/actions.ts` |
| Files | `app/api/assess/file` (upload) and `app/api/assess/file/[id]` (download, permission-checked) |
| Demo | `seedHiring` in `lib/demo.ts` |

## What is verified

- Unit and database tests (PGlite with the real migrations): marking for every automatic type, all-or-nothing multiple
  choice, recruiter marks winning over automatic ones, AI suggestions never counting, expiry on read with extra time
  and grace, the monthly allowance, ownership (another recruiter finds nothing), the allowance under two sends at once,
  starting only inside the window and only by the invited person, submitting once, questions locking after a start,
  file bytes round-tripping, templates being valid, and the plain import.
- Clicked through on the local review server with the demo: roles list, pipeline board and Move, results, marking a
  written answer (score updated), the professional's invitation list, the test with live checks, a recorded event and
  the foul-play alert, submitting, the receipt with rating, and "what happens next" with the event record.

**Not verified:** the AI draft and AI marking against a live Groq key (the template fallback was exercised); the
invitation and alert emails against Resend (they log to the console locally); file upload size limits on Neon's HTTP
driver in production; battery and connection readings on real phones; behaviour on a real low-end Android phone.

## Not built yet (Phase A gaps)

- Optional written feedback from the recruiter to the professional (ASM-15).
- Strict integrity (camera and screen checks), and the Coding and Design question types: marked "Later" on the canvas.

Built on 28 Nov 2026 (were gaps): the reminder email (ASM-07, `lib/hiring.ts` `sendReminders`, job
`/api/cron/reminders`, migration `0009`), "all questions on one page" (ASM-09, `TakeRunner`), extra time on the results
screen (ASM-16, `components/hiring/ExtraTime.tsx`), the recruiter's message with the invitation, and "Preview as
candidate". **Reminder timing limit:** Vercel's free plan runs jobs once a day, so a reminder can go out up to a day
earlier than the hour chosen. An hourly job on a paid plan removes that.

## Phase B and C (built 29 Nov 2026)

New question kinds, each with settings in `assessment_items.config` (validated by `content/assessments.ts`):

- **Coding task** (`code`): function name, languages (JavaScript, TypeScript, Python), starter code, tests (arguments as a JSON list, expected value as JSON, hidden or visible, weight), time per test. "Run tests" runs visible tests on the API; all tests run on submit.
- **Front-end task** (`frontend`): HTML, CSS and JavaScript tabs with a sealed preview frame (`sandbox="allow-scripts"`, a content policy that blocks every request out). Marked with the guide.
- **Design task** (`design`): `studio` (screens, shapes, layers, properties, links between screens, Play for a clickable prototype; stored as a JSON scene) or `critique` (the recruiter attaches a PNG/JPEG; the person drops numbered pins with notes). Reviewers pin comments on studio answers.
- **System design** (`system`): parts palette with one shape per part, arrows, 2D and tilted 3D view, "Run a flow", live checks (has a part, no direct arrow, can reach).
- **Video or voice answer** (`recording`): length, takes; live browser transcript, optional Whisper.

Assessment settings: **strict checks** (camera, whole screen) and a **Skill checked** badge name. Several **reviewers** per assessment. **Practice tests** on the professional's Assessments page.

### What is verified

Unit and integration tests: the runner against real code (endless loops, missing functions, no access to `process`/`fetch`/`require`, Python with no environment and no `js` module), media upload rules against a real Postgres (types, sizes, takes, attempt state, strict settings, 90-day purge), reviewer access (a stranger gets not-found), grading, recordings that must belong to the attempt, badges. Not verified: Whisper and Claude snapshot notes against live accounts (off until their keys are set), and camera/screen capture on real phones. Manual live check before relying on them: record one answer and take one strict-check attempt in production and open both on the review page.
