import { contextBridge, ipcRenderer } from "electron";

/** What the signed-out window may do: ask to open the browser, copy the link, send a code, or start over. */
export type DoorAsk = "browser" | "copy" | "cancel";
export type DoorState =
  | { step: "start" }
  | { step: "waiting" }
  | { step: "copied" }
  | { step: "checking" }
  | { step: "done"; name: string }
  | { step: "failed"; message: string };
export type DoorBridge = {
  ask: (what: DoorAsk) => void;
  code: (typed: string) => void;
  on: (hear: (s: DoorState) => void) => void;
};
const bridge: DoorBridge = {
  ask: (what) => ipcRenderer.send("door", what),
  code: (typed) => ipcRenderer.send("door", { code: String(typed).slice(0, 20) }),
  on: (hear) => void ipcRenderer.on("door", (_, s: DoorState) => hear(s)),
};
contextBridge.exposeInMainWorld("recallDoor", bridge);
