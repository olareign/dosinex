/**
 * The public half of a key pair whose private half was thrown away. It only fixes the id of the build loaded from a
 * folder (UNPACKED_EXTENSION_ID in packages/recall), so Recall can tell it is ours. The stores give their own ids.
 */
const KEY =
  "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA+nEphx77zrElOK+c1LByVi5wSetNmcH0PFPdNjq5NBMOxq+TqXh4NXMJGdv9+v8kw/ScLqK5XHAdEs6Aqe9t3JozpA2GeD6vbolNLM/kMy98oFPiOO1KJpyMCdYlMnuaqbwGmbJ+cQqGTgMMnlb6BG49nBLvh+GwUSPxMxV8oi0FxhyGQN5W9kffDTvjKY8dUTYEQNbg0XFOYax6Ozeqb9gVXwIJqWmJVzwfKEN8f0/ANwteuMUxzJ8GfXldfMisHc2SRUVzZrY48SNsmt4IEjzGZNiVADxZJ3vOP++7IB2z8Gm8/Zhxw0piRtOPck2LgkvLQqEldolKFF4uhYMDkwIDAQAB";

export function manifest(recall: string, version: string, forStore: boolean) {
  return {
    manifest_version: 3,
    name: "Dosinex Recall",
    version,
    description: "Your own interview stories and their cue words, in a side panel you open with one key.",
    ...(!forStore && { key: KEY }),
    icons: { 16: "icons/16.png", 32: "icons/32.png", 48: "icons/48.png", 128: "icons/128.png" },
    // side panel: the panel itself. storage: the sign-in and the answers about each site. identity: the sign-in window.
    // activeTab: the address of the tab the person opened Recall on, and no other.
    // tabCapture: the sound of that same tab, after the person starts a live call. scripting: puts the answer card on it.
    permissions: ["sidePanel", "storage", "identity", "activeTab", "tabCapture", "scripting"],
    // Only Recall's own page may ask for either.
    externally_connectable: { matches: [`${recall}/*`] },
    // sidePanel.open() starts at 116.
    minimum_chrome_version: "116",
    action: { default_title: "Open Recall" },
    side_panel: { default_path: "panel.html" },
    background: { service_worker: "background.js", type: "module" },
    commands: { _execute_action: { suggested_key: { default: "Alt+X" } } },
    content_security_policy: {
      extension_pages: `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src ${recall}; base-uri 'none'; form-action 'none'`,
    },
  };
}
