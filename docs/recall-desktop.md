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
| The card                  | The browser extension's own card (`apps/recall-extension/src/card.ts`) in a window of its own      |
| Between the page and app  | The messages the extension uses (`packages/recall/src/extension.ts`), found as `recallDesktop`     |
| Shortcuts from other apps | Alt+S screenshot, Alt+A help, Alt+P pause. Only during a call, and only if the person wants them   |

Only Recall's own address opens in the app, and only it can speak to the app. Every other site, Dosinex too, opens in the person's
browser. Someone who is not signed in sees Recall's own sign-in page (`apps/recall-web/proxy.ts`), never the website's front page. The app keeps one small file: where the
card was, and how see-through.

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

1. Raise `version` in `apps/recall-desktop/package.json` (or the extension's) and `DOWNLOADS_VERSION` in `packages/recall/src/downloads.ts`.
2. `pnpm --filter @dosinex/recall-desktop build`, then `node scripts/pack.mjs --all` in its folder. For the extension: build it for
   live into a folder called `Dosinex Recall extension`, and `zip -qrX Dosinex-Recall-Extension.zip` that folder.
3. Put the three installers and the extension's zip in a GitHub release named `recall-apps-` and the version, marked as a pre-release until the apps are signed.
4. Release the website. Its pages `/get` (anyone) and `/apps` (signed in) link to those files, with the steps for each computer.

Once Apple and Microsoft have checked the app, or a store lists the extension, set it to true in `PUBLISHED`: the "Not published yet"
tag goes. Then shorten the steps too.

## What the computer asks for

On a Mac: the microphone, and "Screen & System Audio Recording", once each. After the second, Recall must be opened again. Sound
needs macOS 14.2 or later. Windows only has its microphone switch.

## Not done yet

- **Never tried with a real call.** Tests use a stand-in for the computer's sound. Try one call in Zoom or Teams on a Mac, and one on
  Windows, before anyone is given the app.
- Windows: the code is written for it, but it has only run on a Mac.
- Signing and updates by itself. Without signing, a computer that downloaded it warns before opening it. The download page
  shows how to get past that.
- Hiding the card from a shared screen is not built. It cannot be promised on a newer Mac, where many apps capture it anyway.
