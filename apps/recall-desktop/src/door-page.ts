import type { DoorBridge, DoorState } from "./door-bridge";

/* The window a signed-out person sees: sign in through the browser, or paste the code it shows. */
{
  const { ask, code, on } = (window as unknown as { recallDoor: DoorBridge }).recallDoor;
  const of = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const start = of("start");
  const waiting = of("waiting");
  const typed = of<HTMLInputElement>("code");
  const said = of<HTMLDialogElement>("said");
  const use = waiting.querySelector<HTMLButtonElement>(".use")!;
  let after: (() => void) | null = null;

  for (const [id, what] of [
    ["browser", "browser"],
    ["new", "browser"],
    ["again", "browser"],
    ["copy", "copy"],
    ["cancel", "cancel"],
  ] as const)
    of(id).addEventListener("click", (e) => e.isTrusted && ask(what));
  of<HTMLFormElement>("form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (typed.value.trim()) code(typed.value);
  });
  of("said-ok").addEventListener("click", () => said.close());
  said.addEventListener("close", () => {
    const next = after;
    after = null;
    next?.();
  });

  /** Every action ends in a plain message. */
  const tell = (good: boolean, title: string, text: string, then?: () => void) => {
    of("said-mark").className = `mark ${good ? "ok" : "bad"}`;
    of("said-mark").textContent = good ? "✓" : "!";
    of("said-title").textContent = title;
    of("said-text").textContent = text;
    after = then ?? null;
    if (!said.open) said.showModal();
  };
  const show = (step: "start" | "waiting") => {
    start.hidden = step !== "start";
    waiting.hidden = step !== "waiting";
    if (step === "waiting") typed.focus();
  };
  on((s: DoorState) => {
    use.disabled = s.step === "checking";
    if (s.step === "start") show("start");
    else if (s.step === "waiting") show("waiting");
    else if (s.step === "copied") {
      show("waiting");
      tell(true, "Link copied", "Paste it into your browser, sign in, then come back here.");
    } else if (s.step === "done")
      tell(true, "You're signed in", `Welcome back${s.name ? `, ${s.name}` : ""}. Your card is ready.`);
    else if (s.step === "failed") tell(false, "That didn't work", s.message);
  });
}
