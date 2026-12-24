# Dosinex Recall: build checklist

Status: **steps 0 to 3 built on `feat/recall` (23 Dec 2026), not on staging yet.** Items tick only once they work there, so the list
below stays open. What is built and how it was checked is under "Built so far". Hosting: [recall-setup.md](recall-setup.md).
 Rules and reasons are in [recall.md](recall.md). Tick an item only when it works on
staging and its tests pass, and name the module that owns it.

The order puts working features first. **Step 3 is the first version worth using**: it needs no payments, no public page and no live audio. Those come after.

## Built so far

| Part | Owner | Checked by |
| --- | --- | --- |
| Sign-in through Dosinex, invited people only, delete account | `recall-api/src/auth`, `apps/api/src/recall` | API tests, browser journey |
| My memory: prompt, paste, files, Dosinex CVs, page address, review, delete | `recall-api/src/memory`, `src/dosinex` | API tests, browser journeys |
| Practice: spoken or typed, follow-ups, feedback, try again, save | `recall-api/src/practice`, `src/brain` | API tests, browser journeys |
| Speech on the device, with hint words | `recall-web/lib/speech.ts` | One recorded clip (`e2e/speech.spec.ts`) |
| Cues, with a small floating window | `recall-api/src/cues`, `recall-web/components/cues.tsx` | API tests, browser journey |
| Demo: one tap, a private copy for each visitor, deleted after a day | `recall-api/src/demo` | API tests, browser journeys |
| Live calls: help while you talk, remarks after, practise what was asked | `recall-api/src/calls`, `recall-web/components/live-call.tsx` | API tests, browser journeys |
| Calls written down ahead: likely questions, gaps, move, delete | `recall-api/src/calls`, `recall-web/components/planned.tsx` | API tests, browser journeys |
| Home led by the next call, with any question to try | `recall-web/app/(app)/home`, `components/stage.tsx` | Browser journeys |
| Passes: buy on Paystack, live time counted, free practices | `recall-api/src/passes`, `apps/api/src/recall`, `recall-web/components/pass.tsx` | API tests with a stand-in for Paystack, one browser journey. No real payment yet |
| Video recorder with a script, and videos saved in the browser | `recall-web/components/recorder.tsx`, `lib/{script,film,shelf}.ts`, `recall-api/src/memory` (script files) | Unit tests, browser journeys with a stand-in camera. No real phone yet |
| Private online copies of videos, with admin count, limit, switch and delete | `recall-api/src/videos`, `recall-web/components/online-videos.tsx`, migration 0010 | API tests against a stand-in for R2, a browser journey over two devices. The API tries real storage each time it starts and logs the result |
| Opening scene, invitation to get the app, and a count of devices | `packages/recall/src/install.ts`, `recall-web/components/install.tsx`, `public/opening` | Unit, API and browser journeys. No real phone yet |
| Installing Recall as an app, with an offline page | `recall-web/app/manifest.ts`, `public/sw.js`, `components/install.tsx` | Browser journeys. No real phone yet |
| Income in the admin dashboard | `apps/web/app/(platform)/admin/(console)/recall/income` | Unit tests |
| Browser extension: side panel with stories and cues. **Off** until an admin switches it on. | `recall-extension`, `recall-api/src/extension`, `recall-web/app/connect-extension` | Unit and API tests, the real side panel in Chrome |
| Direct connection: `/mcp`, sign-in, approval page, list and remove, guide for each app. **Off** until an admin switches it on | `recall-api/src/connect`, `recall-web/app/connect`, `recall-web/components/ai-apps.tsx` | API tests with the official MCP client, browser journey (`e2e/connect.spec.ts`) |

Left out of this build: hosted speech backup and recordings given for accuracy.

## Before any code

- [x] Owner picks a design direction: a mix, described under Screens in the plan
- [x] Owner approves the mixed practice and live screens
- [ ] The chosen direction drawn for every screen in steps 1 to 3, light and dark, phone and desktop, and approved
- [ ] Staging finished: site, API, database and secrets
- [ ] `recall`, `r` and `mcp` reserved as page addresses, so nobody can claim them
- [ ] A `recall` database on Neon (staging)
- [ ] Decide which AI service reads memory and writes questions, and the consent wording

## Step 0. Ground

- [ ] `packages/recall`, `apps/recall-api` and `apps/recall-web` build, lint and test in CI
- [ ] The app refuses to start with missing settings, or with fake providers in production
- [ ] First migration, row-level security, and a test that the migrations match the entities
- [ ] Sign-in: a Dosinex user opens `/recall` already signed in, through the internal API with its own secret
- [ ] Access is an allowlist for now (owner and invited testers). Everyone else sees "not open yet"
- [ ] Demo account with made-up history, reset daily, with no outside calls
- [ ] With `RECALL_ENABLED` off, every existing Dosinex test passes unchanged

- [x] Dosinex admin: the Dosinex and Recall switch, the people who have access, and features on or off, for the owner

## Step 1. My memory

- [ ] Copy the prompt; paste the answer; upload `.md`, `.txt` or Claude's `.zip`, with size and type limits
- [ ] Upload a CV file
- [ ] Bring CVs from Dosinex: list the main CV and saved versions, tick which to share, fill in the job from a tailored version
- [ ] Read a published Dosinex page from its address, after the person confirms it is about them
- [ ] Turn sharing off, and see what is new when a shared CV changes
- [ ] "Make my page on Dosinex" for people without one
- [ ] Tests: RCL-14, 15, 16 and 17; a version that was deleted while choosing; an unpublished page; someone else's version id returns
      404; an address on another website is refused; the same fact in two versions appears once
- [ ] A background job sorts it into roles, projects, skills, stories and preferences, with retry and a clear failure message
- [ ] Review each item: keep, edit, remove. Guesses and clashes with the CV say "Check this"
- [ ] The pasted original is deleted after sorting. One action deletes all memory
- [ ] Tests: RCL-1, 2, 3, 5, 6 and 7; another account's item returns 404; the same paste twice; an empty, huge or hostile file

## Step 2. Practice

- [ ] Speech to text on the device behind a `Transcriber` port, with download progress, and the hosted backup when it cannot run
- [ ] Hint words from kept memory and the job passed to the engine, with accuracy measured with and without them
- [ ] Listen only while someone speaks; the model is downloaded once and kept
- [ ] Separate, off-by-default consent for giving recordings to improve accuracy, with delete
- [ ] Accuracy written down for the owner's voice and at least four accents, on a laptop and a phone, before relying on it
- [ ] Set up a session: job title, company, job description, number of questions
- [ ] Questions built from the job and kept memory, and read aloud
- [ ] Record an answer, with microphone help when permission is refused. Typing an answer always works
- [ ] The recording goes straight to private storage; text comes from the device, or from the recording worker as backup; then feedback
- [ ] One or two follow-up questions based on what was said
- [ ] A question outside the person's memory gets a suggested approach labelled "Not in your memory or CV" (RCL-10)
- [ ] Feedback: what to keep, one thing to change, what was left out. It quotes the answer and never invents facts
- [ ] Try again, compare, and save the best answer
- [ ] Recordings are deleted after a stated time, or at once by the person
- [ ] Tests: a dropped upload, a double finish, a silent recording, the AI being down, the daily limit

## Step 2b. Record a video with a script

- [ ] Paste a script, upload `.txt`, `.md` or `.docx`, or start from kept memory; set a time limit
- [ ] The script is split into parts, with a reading time and a warning when it is too long for the limit
- [ ] A shorter ending is drafted, and the person can edit it
- [ ] The script shows near the camera, follows the voice, waits on a pause and moves on part by part
- [ ] Without voice following: a steady speed, the space bar or a tap
- [ ] Time left is always shown; the short ending appears near the limit
- [ ] Pause, start a part again, finish; then watch, download or record again
- [ ] Camera or microphone refused, missing or taken by another app gives a clear message and a way forward
- [ ] Tests: RCL-12 and 13; words skipped or changed while reading; a long pause; the limit reached; a recording interrupted by
      a call; the file opens on iPhone, Android and a computer

## Step 3. Cue screen (first version worth using)

- [ ] Saved answers and stories become short cue words, which the person can edit
- [ ] One screen to keep beside a call or a recorded video interview: search or tap a story and see its cues in large type
- [ ] Every cue is labelled "From your memory" or "Not in your memory or CV"
- [ ] Can be installed from the browser and opened in its own window
- [ ] Works by keyboard, on a phone next to the laptop, and after the connection drops
- [ ] Nothing listens and nothing is hidden. A line reminds the person to check what their interviewer allows
- [ ] A tester goes from memory to practice to cues without help, and we write down what got in the way

## Step 4. Browser extension and live listening

First the extension, showing the step 3 cues. Built, not on staging yet. How to load it: [recall-extension.md](recall-extension.md).

- [ ] `apps/recall-extension`: a side panel for Chrome and Edge that signs in to Recall and finds stories and cues
- [ ] Opens from the toolbar and with Alt+X (Option+X on a Mac). If the shortcut is taken, the person is told how to choose another
- [ ] A "Sharing my screen" button closes the cues and stops listening. The page says the panel is visible when a screen is shared
- [ ] Asks once per site whether the interview allows notes or AI help
- [ ] Fewest permissions, privacy answers for the store, and store review allowed for in the dates
- [ ] Tests: RCL-11; signed out; shortcut already taken; panel closed during a session

Then live listening:

- [ ] One-day trial first: capture a browser call's sound on Chrome and Edge, measure delay and accuracy with
      the on-device model across several accents. Record the results here and choose the backup from them
- [ ] `apps/recall-live` as its own service, following the audio section of the plan
- [ ] The question appears, then the matching story and cues. "Another story" is always one tap away
- [ ] Always visible: a listening sign and an End button. Consent before the first session
- [ ] If the sound fails, the step 3 screen carries on working
- [ ] Afterwards, the questions that went badly become the next practice
- [ ] Tests: RCL-4, 8, 9 and 10; reconnect to another copy; a release during a session; a load test that sets the limit per copy

## Step 5. Connect AI apps (MCP)

Built on `feat/recall-mcp`, not on staging yet. How to switch it on: [recall-setup.md](recall-setup.md), section 7.

- [ ] One server at `/mcp`: `get_career_guide`, `submit_career_memory`, `get_import_status`
- [ ] Sign-in through a maintained OAuth library; connections listed and revocable in Account
- [ ] A real import from Claude, then Codex, then ChatGPT where the plan allows. Anything that cannot connect says "Not available yet"
- [ ] Tests: a wrong or expired token, someone else's token, too many calls, the same import twice

## Step 6. Open it to people

- [ ] Sign-up for Recall alone, with no portfolio address asked for
- [ ] Product access table, passes, checkout and receipts through Dosinex; prices agreed
- [x] Landing page and pricing page, in dollars and naira, light and dark (`apps/recall-web/components/site`). Prices come from the admin settings; the buttons say "On sale soon". Sample quotes are hidden on the live site until testers give real ones
- [x] Admin: people, usage and cost, limits and prices (`apps/recall-api/src/admin`). Income has its own page
- [ ] A cap on paid backup speech for each pass, enforced on the server
- [ ] Product menu, Plan page, privacy notice and terms
- [ ] Trademark check on the name
- [ ] Payments stay off until a test-mode payment passes

## Every step closes only when

- [ ] Screens, API and tests ship together, with no screen on invented data
- [ ] Lint, build and tests are green, including every role and an anonymous visitor on each endpoint
- [ ] Checked at 390, 768 and 1280px, light and dark, and once on a real low-end phone
- [ ] The demo shows the new feature
- [ ] A review pass is done, and what was not verified is written down

## What we can borrow from Dosinex

Copy the approach, not the import: Recall does not depend on `packages/shared`.

| Need | Existing code to learn from |
| --- | --- |
| Recording in the browser, takes, live text | `apps/web/components/tasks/Recorder.tsx` |
| Upload tickets, storage, recording to text | `apps/api/src/media/` |
| Reading a CV and checking the AI's answer against it | `apps/web/lib/cv-import/` |
| Structured AI answers with limits | `apps/web/lib/tailor/` |
