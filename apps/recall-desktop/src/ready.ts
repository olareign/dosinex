import type { SetupBridge } from "./setup";

/* The page that asks for the microphone and the sound of calls, the first time Recall opens on a Mac. */
{
  const { ask, on } = (window as unknown as { recallSetup: SetupBridge }).recallSetup;
  const of = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const go = of<HTMLButtonElement>("go");
  for (const what of ["mic", "sound", "go", "again"] as const) of(what).addEventListener("click", () => ask(what));
  of("later").addEventListener("click", () => ask("go"));
  on(({ mic, sound, asked }) => {
    of("mic").hidden = mic;
    of("mic-done").hidden = !mic;
    of("sound").hidden = sound;
    of("sound-done").hidden = !sound;
    go.disabled = !(mic && sound);
    of("later").hidden = mic && sound;
    of("again").hidden = !asked || sound;
    of("say").textContent =
      asked && !sound
        ? "Turned it on already? Your Mac may need Recall to open again first."
        : "A speech service turns the sound into words. The sound is never kept.";
  });
}
