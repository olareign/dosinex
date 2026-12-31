/* Loaded before the app. RECALL_WINDOWS: it takes this computer for a Windows one. */
if (process.env.RECALL_WINDOWS) Object.defineProperty(process, "platform", { value: "win32" });
/* It also: remembers what each shortcut does, since a test cannot press a key in another app. */
const { globalShortcut } = require("electron");
globalThis.pressed = {};
const take = globalShortcut.register;
globalShortcut.register = function (key, job) {
  globalThis.pressed[key] = job;
  return take.call(this, key, job);
};
// What this computer allows is not a test's to find out. RECALL_FIRST: nothing is allowed yet.
const { systemPreferences } = require("electron");
// Linux has no such question, so a run on a Linux test machine is given the same answer as the others.
if (systemPreferences.getMediaAccessStatus || process.platform === "linux")
  systemPreferences.getMediaAccessStatus = () =>
    globalThis.allowed ?? (process.env.RECALL_FIRST ? "not-determined" : "granted");
