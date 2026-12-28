import type { DesktopBridge, FromPage, ToPage } from "@dosinex/recall/extension";
import { contextBridge, ipcRenderer } from "electron";

/* Lets Recall's own page speak to the app. Other pages, such as the sign-in, get nothing. */
if (location.origin === __RECALL_URL__) {
  const bridge: DesktopBridge = {
    tags: true,
    quick: true,
    again: true,
    post: (m: FromPage) => ipcRenderer.send("page", m),
    on: (hear: (m: ToPage) => void) => {
      const f = (_: unknown, m: ToPage) => hear(m);
      ipcRenderer.on("page", f);
      return () => void ipcRenderer.off("page", f);
    },
  };
  contextBridge.exposeInMainWorld("recallDesktop", bridge);
}
