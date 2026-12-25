import { contextBridge, ipcRenderer } from "electron";
import type { FromCard, ToCard } from "../../recall-extension/src/live";

/** What the card's own page may do: hear what to show, and pass on presses, its place and its height. */
export type CardBridge = {
  send: (m: FromCard) => void;
  tall: (height: number) => void;
  on: (hear: (m: ToCard) => void) => void;
};
const bridge: CardBridge = {
  send: (m) => ipcRenderer.send("card", m),
  tall: (height) => ipcRenderer.send("tall", height),
  on: (hear) => void ipcRenderer.on("card", (_, m: ToCard) => hear(m)),
};
contextBridge.exposeInMainWorld("recallCardApp", bridge);
