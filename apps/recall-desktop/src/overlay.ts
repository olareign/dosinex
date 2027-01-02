import { contextBridge, ipcRenderer } from "electron";
import type { FromDesk, ToDesk } from "./desk";
import type { PanelSize } from "./rules";

/** What the card's own page may do: hear what to show, and pass on presses, its place and its size. */
export type CardBridge = {
  send: (m: FromDesk) => void;
  /** The card, as it is drawn now. Panels are in a window of their own and never change it. */
  tall: (height: number, width: number) => void;
  /** The open panel's place beside the card. Null: none is open. `ask`: it needs an answer, so it takes the keyboard. */
  panel: (size: PanelSize | null, ask?: boolean) => void;
  on: (hear: (m: ToDesk) => void) => void;
};
const bridge: CardBridge = {
  send: (m) => ipcRenderer.send("card", m),
  tall: (height, width) => ipcRenderer.send("tall", height, width),
  panel: (size, ask) => ipcRenderer.send("panel", size, ask === true),
  on: (hear) => void ipcRenderer.on("card", (_, m: ToDesk) => hear(m)),
};
contextBridge.exposeInMainWorld("recallCardApp", bridge);
