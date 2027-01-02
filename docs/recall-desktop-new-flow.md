# Recall desktop: the new flow (work in progress)

Built on `feat/recall-desktop-card`. Going live and a new installer wait for the owner's yes.

The approved design is the "New flow (draft)" page of the Recall mockup canvas (version 1798764845-44b6). Each flow
below is built screen for screen from its boards. Board names are given so the canvas can be checked side by side.

## What changes from 0.2.0

- The app window with the website is never shown. It stays hidden and runs the call page only while a call is on.
- After the two permissions, and sign-in only when the person is not signed in, the cue card opens straight away. It is
  the only thing on the screen: no window behind it, and it can be moved anywhere.
- Practice and the "what would you like to do" start screen are gone from the app. The website keeps them.
- Every 0.2.0 card feature stays. The new parts are added: a pass bar, call details in 3 steps, a connection icon,
  past calls, and panels that open below the card, never over the answer.
- Card action buttons are icons, with their name shown on hover. Words appear only for values, such as the field or speed.

## Flows

| # | Flow | Boards | State |
| - | ---- | ------ | ----- |
| 1 | Permissions, then sign-in only when not signed in, with done and waiting states | V2Permissions, V2PermDone, V2SignIn, V2SignInWait, V2SignInDone | done |
| 2 | Card opens straight away: new layout, movable, no background, ready screen, Start | V2Ready, V2ReadyDark, V2ReadyFilled, V2Bottom, V2Speed, V2Opacity, V2Field | done (details form is Flow 5) |
| 3 | Listening and answers: sound bars, notices, ask bar, pause, fold, end, call ended | V2Listening, V2Answer, V2AnswerDark, V2Collapsed, V2More, V2Ended | done, real call on staging still to check |
| 4 | Pass bar at the top with used and left, buying more in its panel | V2Plan, V2Buy | done |
| 5 | Call details in 3 steps (CV with up to 5 saved and its summary, target job and role, focus topics), Save and Cancel on each | V2Details, V2SavedCVs, V2CvReading, V2CvSummary, V2CvFailed, V2Job, V2Focus, V2FocusNoCV | done |
| 6 | Connection icon, refresh and reconnect | V2Lost, V2Reconnect, V2Back, V2LostAnswer | done |
| 7 | Past calls: list, How it went, Conversation, delete | V2Calls, V2CallsTalk, V2CallsNone, V2CallsDark | done |
| 8 | Every screen set beside its board in light and dark, forms outside the card, a CV and a role needed | every board | done; a real call on staging still to check |

## The owner's decisions on the five open points (Jan 1, 02:03 Lagos)

1. Pass time counts only from Start, as drawn. The card opens ready and nothing is counted until Start.
2. Pass time stops while the connection is lost.
3. The card says "meeting" in places, but only the word changes. Answers are written the same way.
4. Company stays in step 2 of the call details.
5. Field and role suggestions use the jobs on the CV and the person's past calls, and also offer related fields and roles
   that match the CV.

## How to run and test

```
pnpm install
pnpm --filter @dosinex/recall build
pnpm --filter @dosinex/recall-desktop test        # unit tests
pnpm --filter @dosinex/recall-desktop build       # builds dist/
pnpm --filter @dosinex/recall-desktop test:e2e    # Electron tests (needs a display, e.g. xvfb-run on Linux)
```

The e2e tests start a local API and website. See `docs/recall-desktop.md`, "Commands".

## Progress log

- Branch made and pushed. This file added.
- Flow 1 done. One floating window without a frame (`welcome.html`, `welcome-page.ts`, `welcome-bridge.ts`) replaces
  `setup.html` and `door.html`: step 1 sound, step 2 sign in, with its waiting, code and done states, light and dark
  (the choice is kept in `card.json` as `theme`). After the permissions the app asks Recall who is signed in
  (`GET /api/desk/me`, a new route on the website for the app only) and shows step 2 only when nobody is. Schibsted
  Grotesk is now bundled with the app (`assets/`, SIL Open Font License). Until Flow 2, signing in still leads to the
  old start page.
- Not on the board, so added quietly: the window has no frame or close button, so Esc or Ctrl/Cmd+W closes it.
- Not run yet: the Electron e2e tests. They still look for the old windows' texts in places and are updated in Flow 8.

- Flow 2 done. After sign-in the app opens the cue card at once (`openDesk` in `main.ts`) and nothing else. The card
  (`card-app.ts`, new) follows V2Ready and V2Bottom in light and dark: connection icon, light/dark switch and pass bar
  at the top; the ready screen with Start; the dark ask bar; the tinted bottom row with the logo, field, speed, past
  calls, drag handle, opacity, play/pause, fold, More and End. Speed, opacity and More open below the card. The card
  reads the person and their pass from `GET /api/desk/me`. Start (or Alt X from any app) creates the call through
  `POST /api/desk/calls` (new: the route fills in the rest, marks it allowed because the card says so beside Start,
  and picks the CV marked for the next call), then the hidden window loads that call's page and starts listening.
  Errors show below the card with a plain message (no pass time left, Recall not answering, sound not allowed).
  "Call ended" shows on the card with the minutes and hours left, "See how it went" and "Start a new call".
  The small "Start a call" window is no longer opened. The window behind never shows.
- Deviation from the boards, reported: before a call the ask bar and the screenshot button are greyed out, because
  there is nothing to answer yet.
- For now, the field chip and the past-calls icon open the website (details form is Flow 5, past calls Flow 7).
- `rules.ts`: the card window is now 884 wide (860 plus its edge) and may grow to 960 high for the panels below.

- Flow 3 done in the card and the app: listening pill with moving sound bars, the answer with its status row and
  earlier/later pages, the note "Recall is listening. Your pass time is counting now.", the dark ask bar (Help me now
  turns into a send arrow while typing), pause and carry on, fold to the small bar and back (the window shrinks to the
  bar), More below the card (show to others, shortcuts), End with its question, then "Call ended". The field chip is
  locked during a call. Field icons and the real DXR logo are used as on the boards. When End is pressed, the card
  waits for the page to save the call before it says "Call ended"; if saving fails it says so and keeps the call.

- Flow 4 done. Pressing the pass bar opens "Your pass" below the card: hours left in large type, the bar, hours left
  and used with their percentages, hours bought and the end date, and "Buy more pass" (shown only while passes are on
  sale). "Buy more pass" opens its own panel with "Open the pass page", which opens Recall's pass page in the browser.
  The app then asks Recall every 15 seconds for 10 minutes, and when new hours come in the card says "Pass added. Your
  new hours show here." With no pass the panel says so; for testers and open access the bar is hidden. The pass name
  reads as on the board ("7-day pass").

- Flow 5 done. The field button opens "Before your meeting" below the card, with three steps and Save and Cancel on
  each: (1) Resume & projects: full name, the CV answers follow (saved CVs, up to 5, "No CV, only my memory", or
  upload a PDF or Word file up to 3 MB) and the CV's summary, pulled from the CV and editable; (2) Target job & role:
  field of work (from the admin's list, with "From your CV" on the ones that fit, or typed), role, company, job
  description; (3) Interview focus area: topics from the CV to tap, or common topics with no CV, and "Anything else".
  Save keeps all three steps; Cancel puts back what was saved. The ready screen then says "Ready for {company}" and
  "Details saved. {role or field}, with {CV}…". Start sends the role as the call's title, the company, the CV, and
  the job, focus topics and summary as the call's notes. A new call keeps the job and CV, never the company.
- Server side (additive): migration `0026_cv_briefs.sql` adds `cvs.brief`. `GET /v1/cvs/:id/brief` (owner only)
  works out the summary, topics, roles and fields once per CV with the same sorting as memory (so the admin's AI
  switch and monthly cap apply, nothing invented is kept), falls back to reading plain job and skills lines when the AI
  is off, and keeps the result. Fields come from the CV's jobs, past call titles and nearby fields
  (`guessFields` in `packages/recall`, tested). The desktop proxy gains `GET/DELETE cvs`, `POST cvs` (never sorted
  into memory from the card) and `GET cvs/:id/brief`.
- The call details are kept by the app in memory only, never written to disk.

- Flow 6 done. The connection shows as an icon only (names on hover): green when connected, amber and turning
  while it reconnects, red with a red refresh button when the connection is lost. With no answer on the card it says
  "Connection lost. Recall can't hear the call." and "Press the refresh icon at the top to reconnect."; with an answer
  on the card the answer stays and a note says "Connection lost. This answer stays here. New ones wait until you are
  back online." When it is back: "Back online. Recall is listening again." (or "Still paused."). The folded bar says
  the same in a word. Pass time now stops while the connection is lost (`apps/recall-web/lib/call.ts`: the call's
  clock, which the page reports to Recall, does not run while lost), as the owner decided.

- Flow 7 done. The clock icon opens "Past calls" below the card, in the web app's words: the list on the left
  (title and company, the headline or "Too little was heard to say how it went", day and minutes; more load as it is
  scrolled, ten at a time), and the open call on the right with "How it went" (headline, What went well, Work on this,
  What you were asked) and "Conversation" (what was said, with what Recall suggested under each question). The bin asks
  "Delete this call?" in the panel and deletes through Recall, which checks the call is theirs. "See how it went" on
  "Call ended" opens the same panel on that call. With no calls: "Your calls show here once they end, with how they
  went and what was said." The conversation weaving (`woven`) moved to `packages/recall` so the website and the card
  share it (the card keeps a copy, `src/talk.ts`, because it is bundled on its own).

- Jan 2: `main` had moved on since this branch began (0.2.1 and 0.2.2, commits b9dc309 to c64cd4f, made on the
  owner's account from another session): a website "workspace" page for the card's panels, the "AI notes on" tag
  removed, and 0.2.2 installers. On the owner's word ("overide all current implementation and ensure the flow works
  as instructed") `main` was merged into this branch and the desktop app follows the approved flow: the app's own
  files are this branch's, the tag is back (it is part of 0.2.0, which the flow keeps), and `/workspace` is only
  where the hidden page lands after a call. The website keeps main's workspace page and CV text route; the app does
  not use them. Pass time stops while the connection is lost or broken (both sides' rules kept).
- Flow 8, part 1: the Electron e2e tests are rewritten for the new flow (`e2e/app.spec.ts`): the card opens straight
  after sign-in with no other window, Start listens through the hidden page, End shows "Call ended" and "See how it
  went" opens the call below the card, details saved on the card become the call's role and company (Cancel puts
  back what was saved, a new call drops the company), and a call can be deleted. 3 pass on Linux; the Mac and Windows
  permission tests and the pass-page test only run where they can (no pass for the test person here).

- Jan 2, later: every form moved out of the card into its own window (`panelAt` in `rules.ts`, `placePanel` in
  `main.ts`), so the card stays 860 by 399. This replaces "below the card" in the notes above. A call needs a CV and a
  role; "No CV, only my memory" is gone (V2FocusNoCV shows only until there is a CV). Last time's details are kept on
  Recall (migration `0027_call_details.sql`, `GET/PUT /v1/cvs/details`), and topics come from the CV and the job
  (`POST /v1/cvs/:id/topics`). Measured against 34 boards. Two things differ on purpose: "Optional" reads "CV and
  role needed", and the shadows are smaller, because a window's clear edge would block clicks on what is under it.

- Jan 2, 0.4.0: close and minimize at the top left, the 3, 2, 1 countdown, "How it went" and past calls inside the card
  between calls, and the question mark for help. Built from the V3 boards on the same canvas page. One thing differs: the
  board's "Writing how it went…" reads "Opening how it went…", because the remarks are already written when the card says
  the call ended, so the wait is only for opening them.
- Jan 2, 0.4.1: the pass panel says how many free screenshots are left and what an extra one takes.
- Jan 2, 0.4.2: the shortcut works without opening Recall first, because the app opens with the computer (set once, can be switched off).
