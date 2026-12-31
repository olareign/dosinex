import { contextBridge, ipcRenderer } from "electron";
import type { Toast } from "./rules";

/** What the corner alert's page may do: hear what to say, press its one button, and say how wide it is. */
export type ToastBridge = {
  on: (hear: (t: Toast) => void) => void;
  press: (act: "buy" | "again") => void;
  wide: (width: number) => void;
};
const bridge: ToastBridge = {
  on: (hear) => void ipcRenderer.on("toast", (_, t: Toast) => hear(t)),
  press: (act) => ipcRenderer.send("toast", act),
  wide: (width) => ipcRenderer.send("toast-wide", width),
};
contextBridge.exposeInMainWorld("recallToast", bridge);
