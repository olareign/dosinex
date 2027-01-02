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
// Whether Recall opens with the computer is kept here, so a test never changes this computer's own settings.
// Windows only finds the setting again when it is asked for with the same words, so this does too.
const { app, Notification, session } = require("electron");
globalThis.logins = [];
globalThis.notes = [];
app.setLoginItemSettings = (s) => void globalThis.logins.push(s);
app.getLoginItemSettings = (asked) => {
  const last = globalThis.logins.at(-1);
  const same = JSON.stringify(last?.args ?? []) === JSON.stringify(asked?.args ?? []);
  return { openAtLogin: !!last?.openAtLogin && same, wasOpenedAtLogin: false };
};
Notification.prototype.show = function () {
  globalThis.notes.push(this.title);
};
// RECALL_INSTALLED: it takes itself for the installed app. RECALL_SLOW: Recall's server never answers.
if (process.env.RECALL_INSTALLED) Object.defineProperty(app, "isPackaged", { value: true });
if (process.env.RECALL_SLOW)
  void app.whenReady().then(() => {
    session.defaultSession.fetch = () => new Promise(() => undefined);
  });
