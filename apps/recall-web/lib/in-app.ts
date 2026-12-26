/** The desktop app names itself. It is an app, so it opens on signing in and never on the website's front page. */
export const inDesktopApp = (h: { get(name: string): string | null }): boolean =>
  / Electron\//.test(h.get("user-agent") ?? "");
