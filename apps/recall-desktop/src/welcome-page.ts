import type { Allowed, DoorState, WelcomeBridge, WelcomeView } from "./welcome-bridge";

/* The first window's page: the permissions, then signing in. Every action ends in words on the page itself. */
{
  const api = (window as unknown as { recallWelcome: WelcomeBridge }).recallWelcome;
  const of = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const SUN =
    "M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1l-1.4 1.4M20.5 3.5l-1.4 1.4M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10";
  const MOON = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z";
  const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"></path></svg>';

  for (const lane of document.querySelectorAll(".lane .w")) lane.innerHTML = "<i></i>".repeat(26);

  let dark = false;
  const paint = () => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const name = dark ? "Light mode" : "Dark mode";
    of("flip").setAttribute("aria-label", name);
    of("flip").title = name;
    of("flip-icon").setAttribute("d", dark ? SUN : MOON);
  };
  of("flip").addEventListener("click", () => {
    dark = !dark;
    paint();
    api.theme(dark);
  });
  // The window has no frame, so the keyboard closes it.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "w")) api.close();
  });

  // ── Step 1: sound ──
  for (const [id, what] of [
    ["mic", "mic"],
    ["snd", "sound"],
    ["go", "go"],
    ["again", "again"],
    ["later", "go"],
  ] as const)
    of(id).addEventListener("click", (e) => e.isTrusted && api.setup(what));

  const allowed = ({ mac, mic, sound, asked }: Allowed) => {
    if (!mac) {
      of("mic").textContent = "Open Settings";
      of("mic-why").textContent = mic
        ? "So Recall knows when you are speaking."
        : "Turn on “Let desktop apps access your microphone” in the Settings window that opens.";
      of("snd-why").textContent = "So Recall hears the other person in Zoom, Teams, Meet or any app. Nothing to turn on.";
    }
    const waiting = asked && !sound;
    of("mic").hidden = mic;
    of("mic-ok").hidden = !mic;
    of("mic-row").classList.toggle("on", mic);
    of("snd").hidden = sound || waiting;
    of("snd-ok").hidden = !sound;
    of("snd-wait").hidden = !waiting;
    of("snd-hint").hidden = !waiting;
    of("snd-row").classList.toggle("on", sound);
    of("lane-you").classList.toggle("off", !mic);
    of("lane-them").classList.toggle("off", !sound);
    const n = Number(mic) + Number(sound);
    of("done-count").textContent = n === 2 ? "All set. Recall can hear your calls." : `${n} of 2 done`;
    of<HTMLButtonElement>("go").disabled = n < 2;
    of("later").hidden = n === 2;
    of("again").hidden = !waiting;
    of("say-text").textContent = waiting
      ? "Turned it on already? Your Mac may need Recall to open again first."
      : "Sound is turned into words, and never kept.";
  };

  // ── Step 2: signing in ──
  const typed = of<HTMLInputElement>("code");
  for (const [id, what] of [
    ["browser", "browser"],
    ["new", "browser"],
    ["reopen", "browser"],
    ["copy", "copy"],
    ["back", "cancel"],
  ] as const)
    of(id).addEventListener("click", (e) => e.isTrusted && api.door(what));
  typed.addEventListener("input", () => {
    typed.value = typed.value.toUpperCase();
    note(false, "The code works once, for 5 minutes.");
  });
  of<HTMLFormElement>("form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (typed.value.trim()) api.code(typed.value);
    else note(true, "Paste the code from your browser first.");
  });
  const note = (bad: boolean, text: string) => {
    typed.setAttribute("aria-invalid", String(bad));
    of("code-note").style.color = bad ? "var(--bad)" : "var(--sub)";
    of("code-note").textContent = text;
  };
  let copiedLater: number | undefined;
  const part = (which: "start" | "wait" | "done") => {
    of("sign-start").hidden = which !== "start";
    of("sign-wait").hidden = which !== "wait";
    of("sign-done").hidden = which !== "done";
    if (which === "wait") typed.focus();
  };
  const door = (s: DoorState) => {
    of<HTMLButtonElement>("use").disabled = s.step === "checking";
    if (s.step === "start") part("start");
    else if (s.step === "waiting") {
      part("wait");
      note(false, "The code works once, for 5 minutes.");
    } else if (s.step === "checking") note(false, "Checking the code…");
    else if (s.step === "copied") {
      part("start");
      of("copy-name").textContent = "Link copied. Paste it in any browser";
      of("copy-icon").setAttribute("d", "M20 6 9 17l-5-5");
      clearTimeout(copiedLater);
      copiedLater = window.setTimeout(() => {
        of("copy-name").textContent = "Copy the sign-in link instead";
        of("copy-icon").setAttribute("d", "M9 9h11v11H9zM5 15H4V4h11v1");
      }, 2500);
    } else if (s.step === "done") {
      of("who").textContent = s.name;
      part("done");
      of("step2").className = "did";
      of("step2").querySelector("b")!.innerHTML = TICK;
    } else if (s.step === "failed") {
      if (of("sign-wait").hidden) part("wait");
      note(true, s.message);
    }
  };

  const view = (v: WelcomeView) => {
    dark = v.dark;
    paint();
    const sign = v.step === "sign";
    of("sound").hidden = sign;
    of("side-sound").hidden = sign;
    of("sign").hidden = !sign;
    of("side-sign").hidden = !sign;
    of("step1").className = sign ? "did" : "now";
    of("step1").querySelector("b")!.innerHTML = sign ? TICK : "1";
    of("step2").className = sign ? "now" : "";
    if (sign && v.signedOut) {
      of("sign-title").textContent = "You've been signed out";
      of("sign-text").textContent = "Sign in again in your browser, and it brings you straight back here.";
    }
    document.title = sign ? "Sign in to Dosinex Recall" : "Set up Dosinex Recall";
  };

  api.on({ view, allowed, door });
}
