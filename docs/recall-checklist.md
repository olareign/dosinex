# Dosinex Recall: build checklist

Status: **not started (23 Dec 2026).** Rules and reasons are in [recall.md](recall.md). Tick an item only when it works on
staging and its tests pass, and name the module that owns it.

The order puts working features first. **Step 3 is the first version worth using**: it needs no payments, no public page and no live audio. Those come after.

## Before any code

- [ ] Owner picks a design direction (A Studio, B Notes page, C Cue card, or a mix)
- [ ] The chosen direction drawn for every screen in steps 1 to 3, light and dark, phone and desktop, and approved
- [ ] Staging finished: site, API, database and secrets
- [ ] `recall` and `mcp` reserved as page addresses, so nobody can claim them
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

## Step 1. My memory

- [ ] Copy the prompt; paste the answer; upload `.md`, `.txt` or Claude's `.zip`, with size and type limits
- [ ] Add a CV, or reuse the Dosinex one after agreeing
- [ ] A background job sorts it into roles, projects, skills, stories and preferences, with retry and a clear failure message
- [ ] Review each item: keep, edit, remove. Guesses and clashes with the CV say "Check this"
- [ ] The pasted original is deleted after sorting. One action deletes all memory
- [ ] Tests: RCL-1, 2, 3, 5, 6 and 7; another account's item returns 404; the same paste twice; an empty, huge or hostile file

## Step 2. Practice

- [ ] Set up a session: job title, company, job description, number of questions
- [ ] Questions built from the job and kept memory, and read aloud
- [ ] Record an answer, with microphone help when permission is refused. Typing an answer always works
- [ ] The recording goes straight to private storage; its own worker turns it into text, then feedback
- [ ] One or two follow-up questions based on what was said
- [ ] Feedback: what to keep, one thing to change, what was left out. It quotes the answer and never invents facts
- [ ] Try again, compare, and save the best answer
- [ ] Recordings are deleted after a stated time, or at once by the person
- [ ] Tests: a dropped upload, a double finish, a silent recording, the AI being down, the daily limit

## Step 3. Cue screen (first version worth using)

- [ ] Saved answers and stories become short cue words, which the person can edit
- [ ] One screen to keep beside a call or a recorded video interview: search or tap a story and see its cues in large type
- [ ] Works by keyboard, on a phone next to the laptop, and after the connection drops
- [ ] Nothing listens and nothing is hidden. A line reminds the person to check what their interviewer allows
- [ ] A tester goes from memory to practice to cues without help, and we write down what got in the way

## Step 4. Live listening

- [ ] One-day trial first: capture a browser call's sound on Chrome and Edge, measure delay, accuracy with Nigerian accents, and
      cost. Record the results here and choose the speech service from them
- [ ] `apps/recall-live` as its own service, following the audio section of the plan
- [ ] The question appears, then the matching story and cues. "Another story" is always one tap away
- [ ] Always visible: a listening sign and an End button. Consent before the first session
- [ ] If the sound fails, the step 3 screen carries on working
- [ ] Afterwards, the questions that went badly become the next practice
- [ ] Tests: RCL-4, 8 and 9; reconnect to another copy; a release during a session; a load test that sets the limit per copy

## Step 5. Connect AI apps (MCP)

- [ ] One server at `/mcp`: `get_career_guide`, `submit_career_memory`, `get_import_status`
- [ ] Sign-in through a maintained OAuth library; connections listed and revocable in Settings
- [ ] A real import from Claude, then ChatGPT, then Gemini, with each app's limits stated on the page
- [ ] Tests: a wrong or expired token, someone else's token, too many calls, the same import twice

## Step 6. Open it to people

- [ ] Sign-up for Recall alone, with no portfolio address asked for
- [ ] Product access table, passes, checkout and receipts through Dosinex; prices agreed
- [ ] Front page, product menu, Plan page, privacy notice and terms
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
