# Dosinex Recall: browser extension

> **Not part of the product since 26 December 2026.** The desktop app took its place. The code in `apps/recall-extension` is kept to
> learn from, and the desktop app still uses its card. The website, API and admin parts it needs were taken out, so it no longer
> connects. The last version where everything works together is the git tag `recall-extension-0.2.1`.

A side panel for Chrome and Edge. It finds the person's stories and shows their cue words in large type. During a live call it
lends Recall's page the sound of the call's tab, and shows the answers on a card there. It records nothing and reads no page. Code: `apps/recall-extension`. API: `apps/recall-api/src/extension`. Why it is built this way:
[decisions.md](decisions.md).

It is **off** until an admin turns on "Browser extension" in Dosinex admin, Recall, Plans & features.

## Try it on your own computer

Nothing here touches staging. All data is made up and disappears when you stop it.

1. In a terminal, in the folder of this branch, run `pnpm install`, then `pnpm --filter @dosinex/recall-extension try`. Wait for
   "Recall is running".
2. In Chrome, open `chrome://extensions` (in Edge, `edge://extensions`).
3. Turn on **Developer mode**. In Chrome it is at the top right, in Edge at the side.
4. Choose **Load unpacked** and pick the folder `apps/recall-extension/dist-local`.
5. A welcome page opens. It says whether Alt+X (Option+X on a Mac) is free. If not, follow its steps to choose other keys.
6. Open `http://localhost:3110/sign-in` and choose **Try the demo**.
7. Go to any website and press Alt+X, or choose the Recall button in the toolbar. If you do not see the button, choose the puzzle
   piece and pin Dosinex Recall.
8. Choose **Sign in**, then **Allow** on the page that opens.
9. Answer the question about notes, search for a story and open it. Choose **Sharing my screen** and see the cues close.

### A live call

1. Go to the tab with the call and press Alt+X (Option+X on a Mac). This is what lets Recall hear that tab, and no other.
2. Choose **Start a live call** in the panel. Recall opens. Fill in the call and go to the call screen.
3. Press **Start listening**. The browser does not ask what to share. The first time it asks for the microphone.
4. You are back on the call, with the card on it. Drag it by its top bar, or select the bar and use the arrow keys. **Background**
   sets how see-through it is. **Float outside** puts it in a window above other apps, which browsers always draw solid.

For a call in another app, start on Recall's page as usual and use **Float** there. The demo account listens on the device, so it
cannot hear a tab; its sample call shows on the card.

To remove it, choose **Remove** under Dosinex Recall on the extensions page.

## Use it with staging or the live site

Each build talks to one Recall. Load the folder it makes, `apps/recall-extension/dist`, as in steps 2 to 5 above.

| For     | Command                                                                              |
| ------- | ------------------------------------------------------------------------------------ |
| Staging | `RECALL_URL=https://<staging address> pnpm --filter @dosinex/recall-extension build` |
| Live    | `pnpm --filter @dosinex/recall-extension build`                                      |
| A store | `FOR_STORE=true pnpm --filter @dosinex/recall-extension build`                       |

Before the switch is turned on, the API must have run migration `0004_extension.sql` (it does so when it starts), then the web app
must be deployed. `RECALL_EXTENSION_IDS` on recall-api lists the extensions that may connect. Leave it empty for the build loaded
from a folder. After publishing, put the ids that the Chrome and Edge stores give, separated by commas.

If Vercel asks visitors to sign in to Vercel before they see the staging address, the extension cannot reach it. Use an address
without that protection.

## How it behaves

| Moment                       | What happens                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Signing in                   | A Recall page asks the person to allow it. No password is typed in the extension                                |
| What it may read             | Saved cues with their question and story. It cannot change anything or see CVs, practices or the rest of memory |
| Staying signed in            | 30 days, or one day for the demo. Account lists each browser and can disconnect it at once                      |
| A new site                   | Asks once whether the interview allows notes or AI help. The answer stays in that browser                       |
| Not sure, or no              | Cues stay closed on that site, and the person can change the answer                                             |
| Another tab or site          | Cues stay closed until Recall is opened there, because until then it cannot tell which site it is               |
| A page that is not a website | It asks again each time the panel opens                                                                         |
| Sharing my screen            | Cues close in every window until the person says they have stopped                                              |
| Offline                      | Cues already on screen stay, with a note. They are not saved to the computer                                    |
| Panel closed during sign-in  | Sign-in still finishes, and the panel is ready when it is opened again                                          |

## What is verified

On 23 Dec 2026, with the real API, the real web app and a stand-in for Dosinex, in the Chrome 159 installed on a Mac: installing from
a folder, the side panel opening from the toolbar action, approving and refusing, every row of the table above, disconnecting on
Account, the demo, the switch, and another extension that already uses Alt+X.

Not verified:

- Pressing Alt+X by hand. The tests trigger the same toolbar action the shortcut is tied to, and check that Chrome gave us the keys.
- Microsoft Edge, Windows, Linux and Chrome 116, the oldest version allowed.
- Staging or the live site, a real Dosinex sign-in, and what the stores think of it.
