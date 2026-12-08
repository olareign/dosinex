import { installState, type InstallState } from "./install";

/** Chromium's install event; not in the DOM typings. */
type InstallPromptEvent = Event & { prompt: () => Promise<void> };

const DISMISSED = "dsx-install-dismissed";
let prompt: InstallPromptEvent | null = null;
let dismissed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// Listens as soon as this module loads: the browser may offer the install before the card is on screen.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    prompt = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    prompt = null;
    dismiss();
  });
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function snapshot(): InstallState {
  let saved = false;
  try {
    saved = localStorage.getItem(DISMISSED) === "1";
  } catch {
    // Private browsing can refuse storage; the card then stays dismissed for this visit only.
  }
  return installState({
    standalone: window.matchMedia("(display-mode: standalone)").matches,
    dismissed: dismissed || saved,
    hasPrompt: prompt !== null,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

export function dismiss() {
  dismissed = true;
  try {
    localStorage.setItem(DISMISSED, "1");
  } catch {
    // See above.
  }
  emit();
}

export async function install() {
  const offer = prompt;
  if (!offer) return;
  // An offer can only be used once.
  prompt = null;
  await offer.prompt();
  emit();
}
