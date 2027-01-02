import { contextBridge, ipcRenderer } from "electron";

/*
 * The first window: the two permissions, then signing in through the browser when the person is not signed in yet.
 * Both steps live in one floating window, so moving from one to the other never opens something new.
 */

/** What the computer allows Recall. `asked`: the person was sent to Settings for the sound of their calls. */
export type Allowed = { mac: boolean; mic: boolean; sound: boolean; asked: boolean };
/** `again`: opens Recall afresh, which a Mac may need before a new permission counts. */
export type SetupAsk = "mic" | "sound" | "go" | "again";
/** Signing in: open the browser, copy the link, or start over. */
export type DoorAsk = "browser" | "copy" | "cancel";
export type DoorState =
  | { step: "start" }
  | { step: "waiting" }
  | { step: "copied" }
  | { step: "checking" }
  | { step: "done"; name: string }
  | { step: "failed"; message: string };
/** Which step shows, and in which colours. */
export type WelcomeView = { step: "sound" | "sign"; dark: boolean; signedOut?: boolean };
export type WelcomeBridge = {
  setup: (what: SetupAsk) => void;
  door: (what: DoorAsk) => void;
  code: (typed: string) => void;
  theme: (dark: boolean) => void;
  close: () => void;
  on: (hear: {
    view: (v: WelcomeView) => void;
    allowed: (a: Allowed) => void;
    door: (s: DoorState) => void;
  }) => void;
};
const bridge: WelcomeBridge = {
  setup: (what) => ipcRenderer.send("setup", what),
  door: (what) => ipcRenderer.send("door", what),
  code: (typed) => ipcRenderer.send("door", { code: String(typed).slice(0, 20) }),
  theme: (dark) => ipcRenderer.send("welcome", { dark: dark === true }),
  close: () => ipcRenderer.send("welcome", { close: true }),
  on: (hear) => {
    ipcRenderer.on("welcome", (_, v: WelcomeView) => hear.view(v));
    ipcRenderer.on("setup", (_, a: Allowed) => hear.allowed(a));
    ipcRenderer.on("door", (_, s: DoorState) => hear.door(s));
  },
};
contextBridge.exposeInMainWorld("recallWelcome", bridge);
