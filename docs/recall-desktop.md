# Dosinex Recall: desktop app

Recall's website in its own window on a Mac or a Windows computer, with two things a browser cannot give it: the sound of any app
without a question each time, and the answer card above every other app. Code: `apps/recall-desktop`. Why it is built this way:
[decisions.md](decisions.md).

It is **off** until an admin turns on "Desktop app" in Dosinex admin, Recall, Settings. While it is off the app still opens Recall,
but shows no card.

## How it works

| Part                      | Where                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| Listening, answers        | The website, unchanged. A new release of the website reaches everybody without a new app           |
| The computer's sound      | The app answers the page's request by itself (`main.ts`, `permissions`)                            |
| The card                  | The browser extension's own card (`apps/recall-extension/src/card.ts`) in a window of its own      |
| Between the page and app  | The messages the extension uses (`packages/recall/src/extension.ts`), found as `recallDesktop`     |
| Shortcuts from other apps | Alt+S screenshot, Alt+A help, Alt+P pause. Only during a call, and only if the person wants them   |

Only Recall's own address can speak to the app. Other sites open in the person's browser. The app keeps one small file: where the
card was, and how see-through.

## Commands

| For                                | Command                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------- |
| Tests                              | `pnpm --filter @dosinex/recall-desktop test`, then `test:e2e`             |
| An app for this computer, for live | `pnpm --filter @dosinex/recall-desktop run pack` makes `release/`         |
| One for another address            | Put `RECALL_URL=https://…` (and `DOSINEX_URL=https://…`) before it        |

`test:e2e` needs the API and the website built first, and downloads Electron the first time. It opens real windows for about
half a minute, without sound.

## What the computer asks for

On a Mac: the microphone, and "Screen & System Audio Recording", once each. After the second, Recall must be opened again. Sound
needs macOS 14.2 or later. Windows only has its microphone switch.

## Not done yet

- **Never tried with a real call.** Tests use a stand-in for the computer's sound. Try one call in Zoom or Teams on a Mac, and one on
  Windows, before anyone is given the app.
- Windows: the code is written for it, but it has only run on a Mac.
- Installers, signing and updates by itself. Without signing, a computer it was sent to warns before opening it.
- Hiding the card from a shared screen is not built. It cannot be promised on a newer Mac, where many apps capture it anyway.
