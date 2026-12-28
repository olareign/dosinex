import { contextBridge, ipcRenderer } from "electron";

/** What the computer allows Recall. `asked`: the person was sent to Settings for the sound of their calls. */
export type Allowed = { mac: boolean; mic: boolean; sound: boolean; asked: boolean };
/** `again`: opens Recall afresh, which a Mac may need before a new permission counts. */
export type SetupAsk = "mic" | "sound" | "go" | "again";
export type SetupBridge = { ask: (what: SetupAsk) => void; on: (hear: (a: Allowed) => void) => void };
const bridge: SetupBridge = {
  ask: (what) => ipcRenderer.send("setup", what),
  on: (hear) => void ipcRenderer.on("setup", (_, a: Allowed) => hear(a)),
};
contextBridge.exposeInMainWorld("recallSetup", bridge);
