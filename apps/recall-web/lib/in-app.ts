/** The desktop app names itself. It is an app, so it opens on signing in and never on the website's front page. */
export const inDesktopApp = (h: { get(name: string): string | null }): boolean =>
  / Electron\//.test(h.get("user-agent") ?? "");

/** Sets aside the app bar's place before the first paint, so nothing jumps. The bridge is there before any script runs. */
export const APP_START = `if(window.recallDesktop)document.documentElement.dataset.app="";`;
