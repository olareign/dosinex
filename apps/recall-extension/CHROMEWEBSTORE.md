# Store listing and privacy answers: Dosinex Recall

> Draft, 2026-12-23. Not submitted. Someone must read it against the stores' current forms, and have the privacy policy checked,
> before it is used. The same answers serve Microsoft Edge Add-ons. Do not include this file in the zip.

## Listing

**Name:** Dosinex Recall

**Short description:** Your own interview stories and their cue words, in a side panel you open with one key.

**Detailed description:**

Keep your own interview stories beside you.

Dosinex Recall opens a panel next to the page you are on. Search the stories you saved in Recall, choose one, and see its cue words in
large type. Every cue says whether it comes from your memory.

How to use it: install it, press Alt+X (Option+X on a Mac) or choose the Recall button, sign in, and allow it on the Recall page that
opens. You need a Recall account with saved cues.

It asks once for each site whether your interview allows notes or AI help, and keeps cues closed if it does not. The panel is visible to
others when you share your whole screen or browser window. Choose "Sharing my screen" to close your cues first.

On a call in a tab, choose "Start a live call". Recall hears that tab after you press Start listening, and shows its answers on a card on
top of the call. Drag the card where you like and choose how see-through it is. Recall stops hearing the tab when you end the call.

It cannot read the pages you visit. You can disconnect it at any time on your Recall Account page.

**Category:** Productivity. **Language:** English.

**Single purpose:** Shows a person's Dosinex Recall cues and live answers beside their interview.

## Permissions

| Permission   | Why                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sidePanel`  | The whole extension is one side panel that shows the person's cue cards                                                                                                                                   |
| `storage`    | Keeps the person signed in, and remembers their answer about notes on each site and whether they are sharing their screen                                                                                 |
| `identity`   | Opens Recall's own approval page so the person can sign in without giving the extension a password                                                                                                        |
| `activeTab`  | After the person opens Recall on a tab, reads that tab's address to ask once per site whether the interview allows notes. It does not read the page                                                       |
| `tabCapture` | After the person opens Recall on the tab with their call and presses Start listening on Recall's page, passes that tab's sound to that page. A picture of the tab is used only when they press Screenshot |
| `scripting`  | Puts the answer card on that same tab. The card adds itself and reads nothing from the page                                                                                                               |

No access to websites is requested (no host permissions), and no content script runs by itself. Only Recall's own address may connect to
the extension.

**Remote code:** No. Everything it runs is in the package.

## Privacy answers

| Data                                | Collected?                   | Sent off the device?                                      | Notes                                                                                                      |
| ----------------------------------- | ---------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Personally identifiable information | Yes                          | Between Recall and the extension only                     | Stories and cues are written by the person and may contain names                                           |
| Authentication information          | Yes                          | To Recall only                                            | A sign-in token that can only read cues. Never a password                                                  |
| Web history                         | No                           | No                                                        | The site name behind each answer about notes is kept in the browser and never sent                         |
| Website content                     | Yes, only during a live call | To Recall, and to the service that turns sound into words | The sound of the one tab the person chose, and a picture of it when they press Screenshot. Neither is kept |
| Personal communications             | Yes, only during a live call | As above                                                  | What is said on the call is turned into words for the answers and remarks, and not kept after the call     |
| Health, financial, location         | No                           | No                                                        |                                                                                                            |
| User activity                       | No                           | No                                                        | No analytics. Searches stay in the panel                                                                   |

Recall's server also sees the browser and system name, such as "Chrome on Mac", so the person can recognise it on their Account page, and
when it was last used.

- [ ] Not sold to third parties
- [ ] Not used or passed on for anything other than the person's cues, answers and remarks
- [ ] Not used to decide on credit or lending

These three are true of the code today. The owner ticks them when submitting.

**Privacy policy address:** needed before submitting. Recall's own privacy notice is not written yet.

## Still needed

| Item                                                                                                                      | Status                        |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Icon, 128 × 128                                                                                                           | Ready: `public/icons/128.png` |
| Screenshots, 1280 × 800: the answer card on a call, a story open beside a call, the question about notes, the closed cues | Not made                      |
| Small tile, 440 × 280                                                                                                     | Not made                      |
| Publisher name, contact email, support address                                                                            | Owner                         |
| Privacy policy and terms for Recall                                                                                       | Not written                   |
| A test account for the store's reviewers, with cues in it                                                                 | Not made                      |

## Versions

| Version | Date       | Changes                                                           | Status |
| ------- | ---------- | ----------------------------------------------------------------- | ------ |
| 0.1.0   | 2026-12-23 | First version: find a story, see its cues                         | Draft  |
| 0.2.0   | 2026-12-25 | Live calls: hears the call's tab, and shows the answers on a card | Draft  |
