const KEY = "dsx-consent";
let accepted: string | null = null;
const listeners = new Set<() => void>();

/** True once this browser has accepted the policy dated `version`. A newer policy asks again. */
export function hasConsent(version: string): boolean {
  if (accepted === version) return true;
  try {
    return localStorage.getItem(KEY) === version;
  } catch {
    // Private browsing can refuse storage; acceptance then lasts for this visit only.
    return false;
  }
}

export function accept(version: string): void {
  accepted = version;
  try {
    localStorage.setItem(KEY, version);
  } catch {
    // See above.
  }
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
