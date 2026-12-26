/* Loaded before the app: remembers what each shortcut does, since a test cannot press a key in another app. */
const { globalShortcut } = require("electron");
globalThis.pressed = {};
const take = globalShortcut.register;
globalShortcut.register = function (key, job) {
  globalThis.pressed[key] = job;
  return take.call(this, key, job);
};
