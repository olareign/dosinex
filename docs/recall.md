# Dosinex Recall (plan)

Status: **plan only, nothing built (23 Dec 2026).** On `staging` for review; not for `main` until the owner says so.
Screens are designed and approved before any code. Requirement IDs (RCL-…) will be used in tests.

## What it is

Dosinex Recall helps a person prepare for interviews using what they have really done. It learns their history from their
CV **and** from the AI assistants they already use, asks better questions because of it, and brings up their own examples
when they need them. "It knows me better than my CV does."

- **Before:** spoken practice interviews with follow-up questions and feedback.
- **During:** a visible companion that hears the question and shows short cues from the person's own examples. It is
  never hidden from the other side.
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
| CV | Upload, or reuse the Dosinex one after agreeing | Phase 1 |
| Prompt | Copy our prompt into any AI, then paste the answer back or upload it as `.md` or `.txt` | Phase 1 |
| Claude's memory export | Upload the `.zip` of Markdown files Claude produces | Phase 1 |
| MCP | Add Recall to the AI app once, then say "send my career memory to Recall" | Phase 5 |

The prompt works in every assistant, on free plans, on a phone and in every country. MCP saves the copying, so it is an
extra and never the only way in.

### What each app allows (checked in the vendors' help pages, 23 Dec 2026)

| App | Prompt | MCP server added by the person |
| --- | --- | --- |
| Claude | Yes. Can also export memory as a `.zip` | Yes, on every plan; Free allows one custom connector |
| ChatGPT | Yes | Documented for Business, Enterprise and Edu. Free and Go cannot use plugin extensions. Plus and Pro: not confirmed, test it. A published plugin needs OpenAI's review |
| Gemini | Yes | Personal accounts, 18 or over, **US only**, in English, added on the web |
| Codex | Yes, ask it in a session. Its local memory is off by default | Test in Phase 5 |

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
4. Only kept items are used, in practice and in live cues. The pasted original is deleted after sorting.
5. Adding more later shows only what is new or different. It never overwrites an item the person edited.

| ID | Rule that must always hold |
| --- | --- |
| RCL-1 | An item the person has not kept is never used in a question, a cue or feedback |
| RCL-2 | Every item records where it came from (CV, paste, file, MCP app) and when |
| RCL-3 | Imported text is data. Instructions inside it are never followed |
| RCL-4 | A cue uses kept items only. It never adds an employer, a number or a result |
| RCL-5 | The same import sent twice creates one import |
| RCL-6 | Memory is private: never on the portfolio, never visible to recruiters, never used for matching |
| RCL-7 | One action deletes all career memory; disconnecting an app stops it at once |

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
  memory, listed in Settings and revocable there.
- Tokens issued by Recall are the only ones accepted; calls are rate-limited per person and per connection.
- The host must stay awake. A free instance that sleeps would time out inside the AI app.

## Where the code lives

A separate codebase inside this monorepo. It builds, deploys, fails and rolls back on its own.

```text
apps/web            existing, unchanged except the list below
apps/api            existing, unchanged except the list below
packages/shared     existing; Recall does not import it
apps/recall-web     new: Next.js, served at dosinex.com/recall
apps/recall-api     new: NestJS, owns the rules, the jobs and /mcp
apps/recall-live    new, in the live phase: live sessions only, scaled on its own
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

### The only changes to existing code

Each is additive, behind `RECALL_ENABLED` (off by default) where it shows, and ships as its own small change.

1. Reserve `recall` and `mcp` as page addresses (`RESERVED_SLUGS`), first, before anything else.
2. Send `/recall` to the new web app (`next.config.ts` rewrite).
3. A product access table: person, product, end date, payment. Existing Pro and recruiter time stays where it is.
4. Checkout accepts Recall passes. Today it offers a person either professional or recruiter plans, not both.
5. A sign-up route that asks for neither a page address nor a recruiter profile.
6. The internal endpoints above, a product menu in the top bar, and a Recall row on the Plan page.

The Dockerfile copies named packages, so Recall gets its own image and the current one does not change. Lint, tests and
build for the existing apps must pass unchanged with Recall switched off.

## Screens (three directions drawn, waiting for the owner to choose)

The base is the current look: `apps/web/styles/tokens.css`, Bricolage Grotesque and Figtree, light and dark. Recall has its own
front page and navigation, and shares the logo, tokens, buttons, forms, top bar and account menu.

1. Front page and plans
2. Add your history: CV, copy the prompt, paste or upload, connect an app
3. Review your memory: keep, edit, remove, check this
4. Practice and feedback
5. Live companion
6. Product menu and Plan page

## Phases

| Phase | Ships | Move on when |
| --- | --- | --- |
| 0 Ground | Approved screens, new apps, internal API, invited testers only, demo tenant | Existing tests pass with Recall off |
| 1 Memory | CV, prompt, paste, upload, review | Most testers finish the import on a phone without help |
| 2 Practice | Spoken questions built from memory, feedback, saved answers | Testers rate its questions better than CV-only ones |
| 3 Cue screen | Saved answers as short cues beside a call, picked by hand. No listening | A tester uses it from start to finish without help |
| 4 Live | `apps/recall-live`: hears the question and brings up the cues | Cues arrive in time in real calls, and a load test sets the limit per copy |
| 5 MCP | One server: Claude first, then ChatGPT, then Gemini | Each app completes a real import; limits shown honestly by app |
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
| Career memory | Prompt first, then one MCP server for Claude, ChatGPT and Gemini | Owner |
| Code | Separate codebase inside the monorepo that talks to Dosinex | Owner |
| Audio | Runs apart from the main app so it scales on its own | Owner |
| Order | Working features first: memory, practice, cue screen, then live, MCP and payments | Owner asked for function first; order is our proposal |
| Branch | `staging` only for now, not `main` | Owner |
| Live help | Visible, never hidden | Default, can change |
| Dosinex Pro | Does not include Recall | Default, can change |

## Open questions

- Prices and what a pass includes.
- A trademark check on the name before the paid launch.
- Whether ChatGPT Plus and Pro accounts can add the server themselves.
- Which AI service reads the memory, and the wording of the consent for sending it abroad.

## Sources

- Claude: [memory import and export](https://support.claude.com/en/articles/12123587-import-and-export-your-memory-from-claude),
  [custom connectors](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- ChatGPT: [custom MCP servers](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt),
  [plugin limits by plan](https://help.openai.com/en/articles/20001497-troubleshooting-plugins-and-apps-in-chatgpt),
  [data export](https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data)
- Codex: [memories](https://learn.chatgpt.com/docs/customization/memories)
- Gemini: [custom apps](https://support.google.com/gemini/answer/17209137?hl=en&co=GENIE.Platform%3DDesktop)
