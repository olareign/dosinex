/** The call opened by a press a moment ago. Only that one may start listening by itself, never one that is revisited. */
let opened = "";
export const justOpened = (id: string) => {
  opened = id;
};
export const wasJustOpened = (id: string) => {
  const yes = opened === id;
  if (yes) opened = "";
  return yes;
};
