import { contextBridge, ipcRenderer } from "electron";
import type { FromDesk, ToDesk } from "./desk";

/** What the card's own page may do: hear what to show, and pass on presses, its place and its size. */
export type CardBridge = {
  send: (m: FromDesk) => void;
  /** The card and the panels below it, as they are drawn now. */
  tall: (height: number, width: number) => void;
  on: (hear: (m: ToDesk) => void) => void;
};
const bridge: CardBridge = {
  send: (m) => ipcRenderer.send("card", m),
  tall: (height, width) => ipcRenderer.send("tall", height, width),
  on: (hear) => void ipcRenderer.on("card", (_, m: ToDesk) => hear(m)),
};
contextBridge.exposeInMainWorld("recallCardApp", bridge);
