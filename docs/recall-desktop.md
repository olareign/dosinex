# Dosinex Recall: desktop app

Recall's website in its own window on a Mac or a Windows computer, with two things a browser cannot give it: the sound of any app
without a question each time, and the answer card above every other app. Code: `apps/recall-desktop`. Why it is built this way:
[decisions.md](decisions.md).

It is **off** until an admin turns on "Desktop app" in Dosinex admin: Recall, then Plans & features. While it is off it is not
offered for download, and an app someone already has still opens Recall but shows no card.

## How it works

| Part                      | Where                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| Listening, answers        | The website, unchanged. A new release of the website reaches everybody without a new app           |
| The computer's sound      | The app answers the page's request by itself (`main.ts`, `permissions`)                            |
| The card                  | `apps/recall-extension/src/card.ts`, first written for the browser extension, in its own window     |
| Between the page and app  | The messages at the end of `packages/recall/src/extension.ts`, found as `recallDesktop`            |
| Shortcuts from other apps | Alt+S screenshot, Alt+A help, Alt+P pause, Alt+W minimize the card to its bar or open it, Alt+V let others see the card or not. Only during a call, and only if the person wants them. The list people read is `APP_KEYS` in `apps/recall-web/lib/keys.ts` |
| Alt+X, in every app       | Starts a call, or asks to end the one that is on. Works while Recall waits in the background       |
| Starting from Alt+X       | A small window with the website's `/quick` page. The call then opens in Recall's own window, out of sight |
| Ending                    | The card asks, in the same window, so a shared screen shows it no more than the card. Recall stays out of the way afterwards |
| Back and Forward          | A bar on the website's pages, shown only in the app (`components/app-bar.tsx`)                     |

**Closing the window during a call** asks "Keep the card on?": keep the card on (the window goes, the call and the card carry on),
end the call, or cancel. Quitting asks the same. The icon's menu hides and shows the card.

**The card** shows one answer at a time. `<` and `>`, the arrow keys or a swipe go to earlier ones. Its controls fold away, and a missed
question can be typed. While the website is on its way the window shows the shape of the page (`opening.html`).

**When the call is not heard any more** the card stays, says so and has a Reconnect button. The page connects again by itself, and since
0.1.8 the app also asks the computer for its sound again, three times, without a press (`reconnect` in `main.ts`).

**The card takes any size.** Drag its corner, or use the arrow keys on it; double-click fits it to the answer again. The size is kept
for the next call.

Closing the window when there is no call leaves Recall ready, with an icon at the top of the screen (Mac) or near the clock (Windows). Its menu starts a
call, turns Alt+X off, opens Recall when the person signs in to the computer, and quits. Once it has quit, it cannot hear a key. So the installed app
switches opening with the computer on by itself, once, after the first sign-in, and says so. Whoever switches it off keeps it off
(`startWithComputer` in `main.ts`). Opened that way it has no window, and the first Alt+X brings the card up over any app, within a
second even when the server is slow.

Only Recall's own address opens in the app, and only it can speak to the app. Every other site, Dosinex too, opens in the person's
browser. Someone who is not signed in sees Recall's own sign-in page (`apps/recall-web/proxy.ts`), never the website's front page. The app keeps one small file: where the
card was, its size, how see-through, and whether Alt+X is wanted.

## Commands

| For                                | Command                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------- |
| Tests                              | `pnpm --filter @dosinex/recall-desktop test`, then `test:e2e`             |
| An app for this computer, for live | `pnpm --filter @dosinex/recall-desktop run pack` makes `release/`         |
| One for each kind of computer      | On a Mac: `node scripts/pack.mjs --all` makes the three installers        |
| One for another address            | Put `RECALL_URL=https://…` before it                                      |

`test:e2e` needs the API and the website built first, and downloads Electron the first time. It opens real windows for about
half a minute, without sound.

## Giving people a new version

1. Raise `version` in `apps/recall-desktop/package.json`.
2. `pnpm --filter @dosinex/recall-desktop build`, then `node scripts/pack.mjs --all` in its folder. It writes the version and the
   fingerprint of the Windows file to `packages/recall/src/downloads.ts`. Commit that file.
3. Put the three installers in a GitHub release named `recall-apps-` and the version, marked as a pre-release until the apps are signed.
4. Release the website, only after step 3: the apps look for the files as soon as it is live. Its pages `/get` (anyone) and `/apps` (signed in) link to those files, with the steps for each computer.

**How the app updates itself** (`src/update.ts`). It asks `/api/release` 20 seconds after it opens and every 4 hours.

- Windows: it saves the setup program, checks its fingerprint, and restarts into the new version. During a call, a practice or a
  recording it waits until that is over.
- Mac: a notification and a line in the menu at the top of the screen lead to `/get`. An unsigned Mac app that replaces itself loses
  its microphone and screen permissions, so this stays a choice until the app is signed.
- Version 0.1.5 and older cannot do this. Everybody downloads one more version by hand.
- The "Desktop app" switch in the admin stops updates too.

Once Apple and Microsoft have checked the app, set it to true in `PUBLISHED`: the "Not available on the App Store" tag goes. Then shorten the steps too.

## What others see on a shared screen

An admin can switch this off: "Hidden cue card" in Plans & features. While it is on:

- The app asks the computer to leave the card out of a shared screen. While it is asked to, a small “AI notes on” tag stays where everyone can see it. Forms open in a window of their own beside the card, which is kept out in the same way.
- "Show card to others" is on the card. Turning it on asks first and starts on Cancel. Every call starts with it off.
- **It may not work.** From macOS 15 many meeting apps capture such a window anyway. The card says so on every computer that is not
  in `TRIED` (`rules.ts`), and that list is empty until somebody has tried it.

**To try a computer:** share the whole screen in a real call in Zoom, Teams and Meet, and look from a second device. Add the system
and its main version to `TRIED` only if the card was missing in all three.

## What the computer asks for

On a Mac: the microphone, and "Screen & System Audio Recording". Both are asked for on one page the first time the app opens
(`setup.html`, `ready.ts`), with a way to do it later. Someone who already allowed both never sees it. After the second, the Mac may need
Recall to be opened again, and the page has a button for that. Sound
needs macOS 14.2 or later.

On Windows the same page opens the first time. Windows only has its microphone switch, so the page checks that, opens its place in
Settings when it is off, and says that the sound of calls needs nothing.

## Not done yet

- **Never tried with a real call.** Tests use a stand-in for the computer's sound. Try one call in Zoom or Teams on a Mac, and one on
  Windows, before anyone is given the app.
- Windows: 0.1.6 was opened on a real Windows computer (2026-12-28), but no call has been heard there yet.
- Updating on Windows was not tried on a real Windows computer. Try it once: install one version, release the next.
- Signing. Without signing, a computer that downloaded it warns before opening it. The download page
  shows how to get past that.
- Keeping the card out of a shared screen was not tried with real screen sharing on any computer. See below.
