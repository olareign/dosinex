import { openedOn, startLive } from "./live";
import { type SignedIn, signIn } from "./sign-in";
import { forgetHidden } from "./site";
import { setSession } from "./store";

// The toolbar button and the shortcut both arrive here. Opening the panel this way, rather than letting the browser do
// it by itself, is what lets Recall see which site it was opened on.
chrome.action.onClicked.addListener((tab) => {
  // First, and without waiting: the browser opens a panel only while it is still handling the key press or click.
  chrome.sidePanel.open({ windowId: tab.windowId }).catch((err: unknown) => console.error("[recall] panel", err));
  void openedOn(tab);
  void setSession({ openedAt: Date.now(), hidden: tab.url ? -1 : (tab.id ?? -1) });
});

chrome.tabs.onUpdated.addListener((tabId, { status }) => {
  if (status === "loading") void forgetHidden(tabId);
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === chrome.runtime.OnInstalledReason.INSTALL) void chrome.tabs.create({ url: "welcome.html" });
});

startLive();

let signingIn: Promise<SignedIn> | undefined;
chrome.runtime.onMessage.addListener((message: unknown, sender, answer: (r: SignedIn) => void) => {
  if (message !== "sign-in" || sender.id !== chrome.runtime.id) return false;
  // Two panels, or two taps, share one sign-in window.
  signingIn ??= signIn().finally(() => (signingIn = undefined));
  signingIn.then(answer, () => answer({ ok: false, message: "That sign-in did not finish. Please try again." }));
  return true;
});
