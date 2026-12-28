/* Loaded before the app: remembers what each shortcut does, since a test cannot press a key in another app. */
const { globalShortcut } = require("electron");
globalThis.pressed = {};
const take = globalShortcut.register;
globalShortcut.register = function (key, job) {
  globalThis.pressed[key] = job;
  return take.call(this, key, job);
};
// What this computer allows is not a test's to find out. RECALL_FIRST: nothing is allowed yet.
const { systemPreferences } = require("electron");
if (systemPreferences.getMediaAccessStatus)
  systemPreferences.getMediaAccessStatus = () =>
    globalThis.allowed ?? (process.env.RECALL_FIRST ? "not-determined" : "granted");
