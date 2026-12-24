const SIGNS: Record<string, string> = { "⌃": "Control+", "⌥": "Option+", "⇧": "Shift+", "⌘": "Command+" };
/** Macs give the keys as signs. Words are easier to follow. */
export const sayKeys = (keys: string) => keys.replace(/[⌃⌥⇧⌘]/g, (s) => SIGNS[s] ?? s);

/** The keys that open Recall, or "" when something else already uses them, which the browser does without a word. */
export async function shortcut(): Promise<string> {
  const all = await chrome.commands.getAll();
  return sayKeys(all.find((c) => c.name === "_execute_action")?.shortcut ?? "");
}

export const shortcutPage = (agent: string) => `${/\bEdg\//.test(agent) ? "edge" : "chrome"}://extensions/shortcuts`;
export const openShortcutPage = () => chrome.tabs.create({ url: shortcutPage(navigator.userAgent) });

export const usualKeys = (agent: string) => (/\bMac/.test(agent) ? "Option+X" : "Alt+X");
