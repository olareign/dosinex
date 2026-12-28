# Dosinex Recall (plan)

Status: **private test built on `feat/recall` (23 Dec 2026), not on staging yet; never `main` until the owner says so.**
Memory, practice and cues are built. Later phases are still a plan, designed and approved before any code. Requirement IDs (RCL-…) will be used in tests.

## What it is

Dosinex Recall helps a person prepare for interviews using what they have really done. It learns their history from their
CV **and** from the AI assistants they already use, asks better questions because of it, and brings up their own examples
when they need them. "It knows me better than my CV does."

- **Before:** spoken practice interviews with follow-up questions and feedback.
- **During:** a visible companion that hears the question and shows short cues from the person's own examples, or a
  clearly labelled suggested approach when they have none. The other side can always see that it is
  in use: the desktop app may keep the answers out of a shared screen, but never without an "AI notes on" tag there.
- **After:** the questions that went badly become the next practice.

It is a separate product under Dosinex: one Dosinex account, its own plan. Someone on Dosinex opens it from their
dashboard without signing up again. Someone new can sign up for Recall alone, with no portfolio page, and add one later.
Paying for one product never opens or extends another.

## Career memory

### How it gets in

Connecting an AI app does **not** give Recall access to that app's memory or chats. With MCP the AI app calls us, never the
other way round, so in both routes the person asks their AI to write a career summary. Only the delivery differs.

| Route | How it works | When |
| --- | --- | --- |
| CV file | Upload a PDF or Word file | Phase 1 |
| Dosinex CV | Choose which CVs to share: the main one, any saved tailored versions, or both | Phase 1 |
| Dosinex page address | Read a published page that was made with another email | Phase 1 |
| Prompt | Copy our prompt into any AI, then paste the answer back or upload it as `.md` or `.txt` | Phase 1 |
| Claude's memory export | Upload the `.zip` of Markdown files Claude produces | Phase 1 |
| MCP | Add Recall to the AI app once, then say "Send my career history to Recall" | Built, off until an admin switches it on |

The prompt works in every assistant, on free plans, on a phone and in every country. MCP saves the copying, so it is an
extra and never the only way in.

### Bringing CVs from Dosinex

- **Same account:** Recall lists the main CV and the saved tailored versions by name, job and company. The person ticks the ones to
  share. Recall receives nothing about a version until it is ticked, beyond the name, job and date shown in that list.
- **Tailored versions share the same facts.** In Dosinex a version is wording and order laid over the page, not a copy. So
  Recall keeps each fact once, whichever versions it came from, and uses the version's wording for that job's practice.
- **The job comes with it.** A version saved with a job title and company fills in the practice setup.
- **Another account's page:** the address gives only what is published. To choose saved versions, sign in to that account.
- **No Dosinex page yet:** the same screen offers to make one, and Dosinex can later offer Recall from a saved version.
- **Changes later:** when a shared CV changes, Recall says so and shows what is new. It never changes a kept item by itself.
- **Imported items follow the usual review.** They wait until the person keeps them (RCL-1).
- Recall reads through the internal API with its own secret. It never reads the Dosinex database, and it never opens a web
  address the person typed: it takes the page name from it and asks the internal API.

| ID | Rule that must always hold |
| --- | --- |
| RCL-14 | Only CV versions the person ticked are read, and only from the account they are signed in to |
| RCL-15 | A page address gives published content only: never a draft, a tailored version or contact details that are hidden |
| RCL-16 | Turning sharing off stops new reads at once. The person chooses whether items already kept are deleted too |
| RCL-17 | Nothing goes from Recall back to the Dosinex page without the person asking for it |

### What each app allows (checked in the vendors' help pages, 23 Dec 2026)

| App | Prompt | MCP server added by the person |
| --- | --- | --- |
| Claude | Yes. Can also export memory as a `.zip` | Yes, on every plan; Free allows one custom connector |
| ChatGPT | Yes | Documented for Business, Enterprise and Edu. Free and Go cannot use plugin extensions. Plus and Pro: not confirmed, test it. A published plugin needs OpenAI's review |
| Codex | Yes, ask it in a session. Its local memory is off by default | Documented: `codex mcp add`, then `codex mcp login`. A real import is still to be tried |

An app or plan that cannot connect shows "Not available yet" next to the prompt, which works for everyone, free plans included.

ChatGPT's full data export is not accepted at first: it can take up to 7 days and holds every chat, far more than we need.

### The prompt (first draft)

```text
I am preparing for job interviews and want a summary of my working life to give to an interview coach.
Use only what you remember about me or can find in our past chats. Do not guess, and do not improve anything.

Write it in Markdown under these headings:
1. Roles: job, organisation, dates, what I was responsible for
2. Projects: the problem, what I did myself, tools used, the result, any numbers
3. Skills and tools: with one example of where I used each
4. Decisions and problems: hard choices, failures, disagreements, and what I learned
5. Working style and goals: how I like to work, roles I want next

For every item add "Source: I told you", "Source: seen in our work" or "Source: you are inferring".
If you do not know something, write "Not known".
Leave out health, religion, politics, family, money, passwords, keys, other people's personal details,
and anything confidential to an employer or client.
```

### What happens to it

1. The person pastes or uploads. The size and file type are checked, and zip files are opened with limits.
2. A background job sorts it into items: role, project, skill, story, preference.
3. **The person reviews every item**: keep, edit or remove. Inferred items and anything that disagrees with the CV are
   marked "Check this".
4. Only kept items are used as the person's history, in practice and in live cues. The pasted original is deleted after sorting.
5. Adding more later shows only what is new or different. It never overwrites an item the person edited.

| ID | Rule that must always hold |
| --- | --- |
| RCL-1 | An item the person has not kept is never used in a question, a cue or feedback |
| RCL-2 | Every item records where it came from (CV, paste, file, MCP app) and when |
| RCL-3 | Imported text is data. Instructions inside it are never followed |
| RCL-4 | A cue about the person's own past uses kept items only. It never adds an employer, a number or a result. Anything else is a suggested approach and follows RCL-10 |
| RCL-5 | The same import sent twice creates one import |
| RCL-6 | Memory is private: never on the portfolio, never visible to recruiters, never used for matching |
| RCL-7 | One action deletes all career memory; disconnecting an app stops it at once |

## When the answer is not in the person's memory

Some questions ask about work the person has not done ("How would you cut waiting times in a hospital system?"). Recall can
still help, but it must never look like their own history. Every cue carries one of two labels, in words and not colour alone:

| Label | Where it comes from | How it is worded |
| --- | --- | --- |
| **From your memory** | Items the person kept | Their own story, with a link to the item |
| **Not in your memory or CV** | General knowledge from the AI | A full answer they can say aloud, then two or three points to cover. It answers straight away and never opens with what they have not done; how to use it is up to them |

- Recall looks in kept items first, then for close experience the person can truthfully connect to the question. It suggests
  an approach only when neither fits.
- The label never stands in for the answer, on a first question, a follow-up or a live call. If a sentence may not be shown because it
  claims something they did, only that sentence goes; if none is left, the points become the answer.
- The answer does not mention the missing experience. The label already says it, and the person decides how to present it.
- If the person says they have done it, they add it to their memory in their own words. Recall never adds it for them.
- Practice uses the same labels, so people learn to answer honestly when they lack the experience.

| ID | Rule that must always hold |
| --- | --- |
| RCL-10 | A suggested approach is always labelled "Not in your memory or CV", worded as what the person would do, and never as something they did |

## The MCP server

One server for all apps, following the MCP standard: Streamable HTTP at `/mcp` over public HTTPS.

| Tool | Does |
| --- | --- |
| `get_career_guide` | Returns the headings, limits and what to leave out, so the AI writes the right thing |
| `submit_career_memory` | Sends items to the review list. They are not used until the person keeps them |
| `get_import_status` | Says how many items are waiting and links to the review screen |

- No tool returns stored memory, so a connected app cannot read back what another app sent.
- Sign-in is OAuth with PKCE, through a maintained library, not our own. It must support the ways these apps register
  themselves (Client ID Metadata Documents and Dynamic Client Registration). Tokens are short-lived, limited to sending
  memory, listed in Account and revocable there.
- Tokens issued by Recall are the only ones accepted; calls are rate-limited per person and per connection.
- The host must stay awake. A free instance that sleeps would time out inside the AI app.

### How connecting works

1. The AI app is refused without a token, and the answer tells it where to sign in.
2. It opens the person's browser at `/oauth/authorize`. The library sets its own cookies and hands over to `/connect` in
   recall-web, which uses the person's Recall session. Signed out, they sign in first and come back to the same question.
3. The page says which app is asking, where the answer goes, and what the app can and cannot do. The person allows it or not,
   every time: nothing is remembered from an earlier yes.
4. Recall's web server gets a signed ticket for that answer. The person's browser carries it back to the API.
5. The app swaps its code for tokens. The person sees the connection in Account and can remove it there.

| ID | Rule that must always hold |
| --- | --- |
| RCL-18 | Only the browser the AI app opened can finish a connection. A yes given on a link from somebody else connects nothing |
| RCL-19 | A sign-in code goes only to Claude's or ChatGPT's own address, or to an app on the person's computer |
| RCL-20 | Removing a connection stops it on the next call, even while the feature is switched off |
| RCL-21 | The demo shows connected apps but can never be connected |

| Lasts | How long |
| --- | --- |
| The question on `/connect` | 20 minutes |
| A code | 1 minute, one use |
| An access token | 30 minutes |
| A renewal token | 30 days without use. Each one works once; using it twice ends the connection |
| A connection | A year at most, then the person allows it again |

Codes and tokens are random. Only their hashes are stored, in `connection_records`; a connection is a row in `connections`,
and everything issued for it goes when the row goes.

## Where the code lives

A separate codebase inside this monorepo. It builds, deploys, fails and rolls back on its own.

```text
apps/web            existing, unchanged except the list below
apps/api            existing, unchanged except the list below
packages/shared     existing; Recall does not import it
apps/recall-web     new: Next.js, served at recall.dosinex.com
apps/recall-api     new: NestJS, owns the rules, the jobs and /mcp
apps/recall-live    new, in the live phase: live sessions only, scaled on its own
apps/recall-extension  new: the browser extension, a thin screen over recall-api
packages/recall     new: zod contracts and Recall's own migrations
```

- **Its own database** (`recall`) in the same Neon project, with its own migration history. No table in one database is
  read by the other product.
- **They talk through a small internal API** on `apps/api`, server to server, with a signed short-lived token as `apps/web`
  uses today, but with Recall's own secret and audience. Recall asks: who is this, do they have access until when, start
  a checkout, give me their CV (only after they agree). Nothing else.
- **Dosinex stays the owner** of accounts, sign-in, payments and receipts. Recall stores only the account id.
- **If Recall is down**, Dosinex is unaffected. **If Dosinex is down**, a Recall session already started can finish, but
  nobody new can sign in or buy.
- Closing a Dosinex account tells Recall to delete its data. The request is retried until Recall confirms.

Why not a module in `apps/api`: less to host, but a Recall release could then break Dosinex, and the owner asked for
separation. Why not a separate repository: sign-in, access and checkout changes would need matching releases in two places.
The cost of this choice is one more service and database to run and watch.

### Audio is separate, so it can scale on its own

Ordinary pages are short requests. A live interview holds a connection open for up to an hour. Mixed together, a busy hour
of interviews would slow every page, and each release of the app would cut live calls off. So audio work runs apart:

| Part | Does | Scales by |
| --- | --- | --- |
| `apps/recall-live` | Live sessions: issues the short-lived speech credential, receives finished sentences, streams cues back, counts the minutes | Open sessions |
| Recording worker | Practice: turns a recording into text, then feedback. Same code as `recall-api`, started as its own process, fed by a queue | Jobs waiting |
| `apps/recall-api` | Everything else | Ordinary requests |

- **Audio avoids our servers where it can.** Live audio goes from the browser straight to the speech service, and practice
  recordings go straight to private storage with a short-lived upload link. If a speech provider needs the audio to pass
  through us, only `recall-live` changes.
- **`recall-live` owns no data and no rules.** It asks `recall-api` to reserve, confirm and return minutes, and holds nothing
  that matters only in memory. If a copy stops, the browser reconnects to another and the session carries on.
- **Releases do not cut calls.** A copy being replaced takes no new sessions and lets open ones finish or reconnect.
- **When it is full, it says so.** Each copy has a session limit; past it, the person is told before any minutes are used.
- **If it is down,** practice, memory and payments keep working.
- The limits per copy come from a load test in the live phase, not a guess. No user numbers are quoted before that.

| ID | Rule that must always hold |
| --- | --- |
| RCL-8 | A dropped or moved live session never charges the same minute twice, and unused minutes are returned |
| RCL-9 | Live load cannot slow or stop practice, sign-in or payments |

### Turning speech into text

**Live calls (built 24 Dec 2026, simplified 28 Dec 2026).** One press on `/live` starts a call, `/live/[id]` listens and shows one
answer at a time, and `/past/[id]` has the remarks and the conversation once it ends (words only, kept until the person deletes the
call; migration 0022). The AI for the answers is an admin choice (`recall/answers` in Dosinex admin). Code: `apps/recall-api/src/calls`, `apps/recall-web/lib/call.ts`, `components/live-call.tsx`,
`components/remarks.tsx`, contract in `packages/recall/src/call.ts`, tables in migration `0007_calls.sql`. Hearing a tab needs Chrome
or Edge on a computer and online listening switched on; the microphone works everywhere. Not verified yet: a real call, the real
listening service on a tab, and help written by Claude. `apps/recall-live` was not needed, because the sound goes from the
browser straight to the listening service.

**Since 24 Dec 2026, people who sign in are heard online** (ElevenLabs Scribe v3 Live), because the device's own listener was slow to
start and poor on accents. The browser sends the sound straight to the service with a token that works once; Recall never holds the
sound, and the practice screen says where it goes before the microphone is used. Questions are read in a natural voice by the same
service. The listener below stays for the demo, for accounts without the service, and as the fallback when it is away.

### Speech to text on the person's own device

Speech is turned into text in the browser first, with an open-source model (Moonshine Small streaming, MIT licence, about 166 MB, downloaded
once and kept). With this listener the sound does not leave the device, and an extra hour of speech costs nothing. It serves practice, the script
recorder and live help through one narrow `Transcriber` port, so the engine can change without touching the features.

- **Backup, in order:** a hosted service with a free allowance, then a paid one with a cap for each pass. Used when the device is
  too slow, the model cannot load or the text is poor. The person is told before sound leaves the device.
- **First check, 23 Dec 2026:** Chrome on a four-core Intel laptop took about 0.1 seconds for each second of speech. Clear English
  was good. Casual Indian and Nigerian English had many more mistakes, on only four clips each, so accents decide whether it ships.
- **Second check, 23 Dec 2026:** Tiny (51 MB) was clearly worse on accents, and Medium (305 MB) no better overall for twice the
  download, so Small it is. Hint words helped a little, on four clips a group. The listener needs the COOP and COEP headers
  set in `recall-web/next.config.ts`; without them it does not start.
- **One engine for the first version.** Moonshine Small only, behind the port. No second on-device model and no training of our own.
- **Hint words.** Names, companies and tools from the person's kept memory and the job are passed to the engine as key terms.
  Moonshine's own toolkit supports this and has a browser build; the first check used another loader, so the build must move to
  the toolkit and measure again. Hints help with names. They do not teach an accent. The hosted backup accepts spelling hints too.
- **Only listen while someone speaks,** and keep the model on the device after the first download.
- **Accents later, from real use.** Testers can choose to give recordings for improving accuracy: off by default, asked for
  separately, deletable, and never needed to use Recall. Training starts only when those recordings show where it fails.
- **Still to test:** phones, noise, a whole hour, two people talking, and the owner's and testers' own voices.
- **Hearing the other person** works when the call runs in a browser tab. A call in a desktop app reaches us only through the
  microphone, so not with headphones.

### Always one click away: browser extension and installed app

The owner wants Recall ready beside any page, like Loom, without opening the site first. Three ways in, built in this order:

| Way in | Gives | Phase |
| --- | --- | --- |
| Installed web app (PWA) | Recall in its own window from the dock, taskbar or phone home screen | 3 |
| Browser extension (Chrome and Edge) | A side panel beside the call, opened from the toolbar or with **Alt+X** (Option+X on a Mac) | 4, before live listening |
| Desktop app | Help beside calls in desktop apps such as Zoom | Only if testers need it |

What Chrome allows (checked in its documentation, 23 Dec 2026; the panel, a taken shortcut and reading one tab's address also tried):

- A side panel can open from the toolbar button or a keyboard shortcut, and can stay open as the person moves between tabs.
- Alt+X works while Chrome is in front. We cannot preset it for use from other apps: Chrome limits those suggestions to
  Ctrl+Shift+0 to 9, though a person can choose their own keys in Chrome's shortcut settings.
- If another extension already uses Alt+X, ours is left without a shortcut. We check on install and tell the person.
- After a click or the shortcut, an extension can hear the current tab. It cannot hear a call in a desktop app.

How it is built ([recall-extension.md](recall-extension.md); live listening is still to come):

- The extension holds no rules and no AI keys. It signs in to Recall and uses the same API and `packages/recall` contracts.
- It asks for the fewest permissions that work, and never for access to read every site.
- It is a normal, visible panel. It appears if the person shares their whole screen or browser window, and we say so. A "Sharing
  my screen" button closes the cues and stops listening.
- It learns a site's address only when the person opens Recall there, so cues stay closed on any other site until then.
- Before the first session on each site, it asks the person to confirm that the interview allows notes or AI help.

| ID | Rule that must always hold |
| --- | --- |
| RCL-11 | The extension listens only after the person starts it, shows that it is listening, and stops at once when closed |

### Record a video with a script

For when a person is asked for an intro video or an explanation: they bring a script, read it near the camera and leave with a
finished file.

1. **Script.** Paste it, upload a file or start from kept memory. Choose the time limit. Recall splits the script into parts,
   estimates the reading time and drafts a shorter ending, which the person can edit.
2. **Record.** The script sits at the top, close to the camera, with the current line large and the next one under it. It
   follows the person's voice, waits when they pause and moves on part by part. The time left is always shown.
3. **Wrap up.** Near the limit (30 seconds by default, less for short videos) the script changes to the short ending. If the
   person is on time, they simply carry on with their own ending.
4. **Finish.** Watch it, see the length and the parts covered, then download it, record again or edit the script.

How it is built:

- The video is recorded in the browser and holds only the camera and microphone. It stays on the device unless the person
  chooses to save it.
- Following the voice means matching heard words to the script, using the speech model on the device. Without it, the script moves
  at a steady speed the person sets, or with the space bar or a tap.
- `apps/web/components/tasks/Recorder.tsx` in Dosinex already records video and shows live text; we borrow the approach.
- File type differs by browser (MP4 or WebM). We test the download against what common application forms accept.

| ID | Rule that must always hold |
| --- | --- |
| RCL-12 | A recording never leaves the device unless the person keeps it online or shares it, one video at a time |
| RCL-20 | Each plan sets the longest video, how many videos can be downloaded, and the online space. The same video again is free, and reaching a limit deletes nothing (`recall-api/src/videos`) |
| RCL-18 | An online video opens only for the person who recorded it. Admins see how many there are and how big, never the video or its name. Deleting it, or closing the account, deletes the file |
| RCL-13 | The script never appears in the video, and losing voice following never stops a recording |

### Sharing the hours of a pass

**CVs for calls.** `apps/recall-api/src/cv-list` (a folder called `cvs` is dropped by `pnpm deploy`), table `cvs` and `calls.cv_id` in migration 0021, `components/cv-pick.tsx`. At most five a
person (`CV_MOST`). A call without one works from memory alone, and so does a call whose CV was deleted.

`apps/recall-api/src/hours` (rules), `shared_hours` in migration 0016, `components/share-hours.tsx` and `/join/<token>` (screens),
Dosinex admin: Recall, Shared passes. `active()` in `passes.service.ts` is the one place that decides what someone has: their own
passes less what they gave, plus what they were given. The switches "Sharing a 30-day pass" and "Sharing by email" are in Plans &
features. Sharing needs "Selling passes" to be on, because without it no hours are counted. The demo shares with three made-up people.

### The only changes to existing code

Each is additive, behind `RECALL_ENABLED` (off by default) where it shows, and ships as its own small change.

1. Reserve `recall` and `mcp` as page addresses (`RESERVED_SLUGS`), first, before anything else.
2. Hand a signed-in person over to Recall at its own address (`/api/recall/open`). No rewrite, no shared cookie.
3. A product access table: person, product, end date, payment. Existing Pro and recruiter time stays where it is.
4. Checkout accepts Recall passes. Today it offers a person either professional or recruiter plans, not both.
5. A sign-up route that asks for neither a page address nor a recruiter profile.
6. The internal endpoints above, a product menu in the top bar, and a Recall row on the Plan page.

The Dockerfile copies named packages, so Recall gets its own image and the current one does not change. Lint, tests and
build for the existing apps must pass unchanged with Recall switched off.

## Screens (direction chosen, first screens waiting for approval)

The owner chose a mix of the three directions:

- **Look:** the current Dosinex colours and type.
- **Live:** cues sit in a strip at the top, close to the camera, each with short details under it. The full story and likely
  follow-up questions sit beside the call.
- **Practice:** the question, sound wave, microphone level and voice level take the centre. The matching story, the job, what
  has been covered and what was said sit around it. On a phone these become rows that open.

The base is the current look: `apps/web/styles/tokens.css`, Bricolage Grotesque and Figtree, light and dark. Recall has its own
front page and navigation, and shares the logo, tokens, buttons, forms, top bar and account menu.

1. Front page and plans
2. Add your history: CV, copy the prompt, paste or upload, connect an app
3. Review your memory: keep, edit, remove, check this
4. Practice and feedback
5. Record a video with a script
6. Live companion
7. Product menu and Plan page

**Inside the app since 2026-12-27.** `components/shell.tsx` (menu, top bar, account menu), `components/tour.tsx` (walkthrough; its
stops are the elements marked `data-tour`), `components/skeleton.tsx` (every loading page), `components/my-pass.tsx` and
`Tickets` in `components/pass.tsx`. Motion timings are the `--t`, `--ease-in` and `--step` tokens in `app/globals.css`. The demo
shows a Gold pass with hours shared, a planned call and past calls; "Show me around" in its account menu opens the walkthrough.

## Phases

| Phase | Ships | Move on when |
| --- | --- | --- |
| 0 Ground | Approved screens, new apps, internal API, invited testers only, demo tenant | Existing tests pass with Recall off |
| 1 Memory | CV, prompt, paste, upload, review | Most testers finish the import on a phone without help |
| 2 Practice | Spoken questions built from memory, feedback, saved answers | Testers rate its questions better than CV-only ones |
| 2b Record | Script beside the camera, voice following, time limit, short ending, download | A tester records a timed intro video and sends the file |
| 3 Cue screen | Saved answers as short cues beside a call, picked by hand, in the web app or installed. No listening | A tester uses it from start to finish without help |
| 4 Extension and live | The browser extension with Alt+X, then `apps/recall-live`: hears the question and brings up the cues | Cues arrive in time in real calls, and a load test sets the limit per copy |
| 5 MCP | One server: Claude first, then Codex, then ChatGPT where the plan allows | Each app completes a real import; limits shown honestly by app |
| 6 Open | Sign-up for Recall alone, passes, front page, Plan page | A test-mode payment passes and prices are agreed |

Working features come first: phase 3 is usable without payments, a public
page or live audio. MCP only saves copying, so it follows. Every item is in the [build checklist](recall-checklist.md).

Every phase updates the demo in the same change and passes the gates in the project rules: cross-account tests, every role plus
anonymous, duplicate and concurrent requests, a migration check, and a browser check at 390, 768 and 1280px.

## Decisions

| Decision | Choice | Who |
| --- | --- | --- |
| Name | Dosinex Recall, always written in full in public | Owner |
| Product | Separate plan, one shared Dosinex account | Owner |
| Career memory | Prompt first, then one MCP server for Claude, ChatGPT and Codex | Owner |
| Code | Separate codebase inside the monorepo that talks to Dosinex | Owner |
| Audio | Runs apart from the main app so it scales on its own | Owner |
| Order | Working features first: memory, practice, cue screen, then live, MCP and payments | Owner asked for function first; order is our proposal |
| Design | Dosinex look, cues near the camera, detail beside the call, practice in the centre | Owner |
| Not in memory | Suggested approaches are allowed, always labelled "Not in your memory or CV" | Owner |
| Ways in | Browser extension with Alt+X and an installable app, as well as the website | Owner |
| Record a video | Script at the top that follows the voice, with a time limit and a short ending | Owner |
| Audience | Worldwide: dollar prices with naira as a second currency, and no country-specific wording | Owner |
| First release | A private test at first. Open to anyone with a Dosinex account since 26 December 2026 | Owner |
| Speech to text | On the person's device first, hosted service as backup | Owner asked for our own instead of a paid service |
| Admin | Recall is managed inside Dosinex admin, with a Dosinex and Recall switch | Owner |
| Public pages | Recall has its own landing and pricing pages | Owner |
| Address | `recall.dosinex.com` | Default, can change |
| Branch | `staging` only for now, not `main` | Owner |
| Live help | Its use is never hidden. In the desktop app the answers may be, behind an "AI notes on" tag | Owner, 2026-12-26 |
| Dosinex Pro | Does not include Recall | Default, can change |

## Open questions

- A trademark check on the name before the paid launch.
- Whether ChatGPT Plus and Pro accounts can add the server themselves.
- Which AI service reads the memory, and the wording of the consent for sending it abroad.

## Sources

- Claude: [memory import and export](https://support.claude.com/en/articles/12123587-import-and-export-your-memory-from-claude),
  [custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- ChatGPT: [custom MCP servers](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt),
  [plugin limits by plan](https://help.openai.com/en/articles/20001497-troubleshooting-plugins-and-apps-in-chatgpt),
  [data export](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data)
- Chrome: [side panel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel),
  [keyboard shortcuts](https://developer.chrome.com/docs/extensions/reference/api/commands),
  [tab sound](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture)
- Codex: [memories](https://learn.chatgpt.com/docs/customization/memories)
