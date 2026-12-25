/*
 * Google Analytics for Dosinex and Recall. Both web apps use this file, so they ask and count in the same way. Nothing
 * is loaded from Google until the visitor says yes, and nothing here touches the browser until it is called.
 *
 * Google counts page views, scrolls, outbound clicks, site search, forms, videos and downloads by itself (all switched
 * on in each web stream). The apps add only what Google cannot see: a finished sign-up and a payment.
 */

/** Public by design: both ids are readable in every page they count. */
export const GA_IDS = { dosinex: "G-6M8D0SQMXD", recall: "G-70GBRPK166" } as const;

// ── The answer ─────────────────────────────────────────────────────────────
export type Answer = "yes" | "no" | "none";
const NO = "|no";

/** The visitor's answer for the policy dated `version`. A newer policy asks again. */
export function makeConsent(key: string, version: string) {
  const [yes, no] = [version, version + NO];
  let memory: string | null = null;
  const listeners = new Set<() => void>();
  const read = () => {
    try {
      return memory ?? localStorage.getItem(key);
    } catch {
      // Private browsing can refuse storage; the answer then lasts for this visit only.
      return memory;
    }
  };
  return {
    answer(): Answer {
      const kept = read();
      return kept === yes ? "yes" : kept === no ? "no" : "none";
    },
    /** null asks again. */
    set(answer: "yes" | "no" | null) {
      memory = answer && (answer === "yes" ? yes : no);
      try {
        if (memory) localStorage.setItem(key, memory);
        else localStorage.removeItem(key);
      } catch {
        // See above.
      }
      listeners.forEach((f) => f());
    },
    subscribe(f: () => void) {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
  };
}
export type Consent = ReturnType<typeof makeConsent>;

// ── Counting ───────────────────────────────────────────────────────────────
export type Purchase = { reference: string; amountKobo: number; item: string };
type Params = Record<string, unknown>;
type TrackedWindow = Window & { dataLayer?: unknown[] };
const SIGNING_UP = "ga-signing-up";
const COUNTED = "ga-counted";

export type TrackerOptions = {
  id: string;
  consent: Pick<Consent, "answer">;
  /** Real addresses only, so previews and staging never mix with real visitors. */
  live: (host: string) => boolean;
  /** Pages whose address carries a secret, and the admin's own console. Google hears nothing from them. */
  secret: (path: string) => boolean;
};

export function makeTracker({ id, consent, live, secret }: TrackerOptions) {
  let started = false;
  const layer = (): unknown[] => ((window as TrackedWindow).dataLayer ??= []);
  // Google's script reads the arguments object itself; an array in its place is ignored.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function gtag(..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    layer().push(arguments);
  }

  function start(): boolean {
    if (started) return true;
    if (!live(location.hostname) || consent.answer() !== "yes") return false;
    started = true;
    // Google checks this before each thing it sends. Reading it live means a page change or a "No" counts at once.
    Object.defineProperty(window, `ga-disable-${id}`, {
      configurable: true,
      get: () => consent.answer() !== "yes" || secret(location.pathname),
    });
    gtag("js", new Date());
    gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const script = document.createElement("script");
    script.async = true;
    // Recall's pages accept only files that are offered to other sites, which Google's is.
    script.crossOrigin = "anonymous";
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(script);
    return true;
  }
  const event = (name: string, params: Params) => {
    if (start()) gtag("event", name, params);
  };

  return {
    start,
    /** The form was sent. It becomes a sign-up only if the person then gets in. */
    signingUp(method: string) {
      try {
        sessionStorage.setItem(SIGNING_UP, method);
      } catch {
        // Not counted; the sign-up itself is not affected.
      }
    },
    /** Called on each page. `inside` is where a new account lands, `outside` where someone signs in instead. */
    arrived(path: string, inside: RegExp, outside: RegExp) {
      try {
        const method = sessionStorage.getItem(SIGNING_UP);
        if (!method || !(inside.test(path) || outside.test(path))) return;
        sessionStorage.removeItem(SIGNING_UP);
        if (inside.test(path)) event("sign_up", { method });
      } catch {
        // See above.
      }
    },
    /** Once for each payment on this device, however often its page is opened again. */
    purchase({ reference, amountKobo, item }: Purchase) {
      try {
        if (consent.answer() !== "yes" || sessionStorage.getItem(`${COUNTED}-${reference}`)) return;
        sessionStorage.setItem(`${COUNTED}-${reference}`, "1");
      } catch {
        // Google also drops a second purchase with the same transaction id.
      }
      const value = amountKobo / 100;
      event("purchase", {
        transaction_id: reference,
        value,
        currency: "NGN",
        items: [{ item_id: item, item_name: item, price: value, quantity: 1 }],
      });
    },
  };
}
export type Tracker = ReturnType<typeof makeTracker>;
