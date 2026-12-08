export type InstallState = "hidden" | "prompt" | "ios";

/** Which install help to show. iPhones and iPads have no install prompt, so they get the steps instead. */
export function installState(input: {
  standalone: boolean;
  dismissed: boolean;
  hasPrompt: boolean;
  userAgent: string;
  maxTouchPoints: number;
}): InstallState {
  if (input.standalone || input.dismissed) return "hidden";
  if (input.hasPrompt) return "prompt";
  // iPadOS calls itself a Mac; a touch screen gives it away.
  const ios =
    /iphone|ipad|ipod/i.test(input.userAgent) || (/macintosh/i.test(input.userAgent) && input.maxTouchPoints > 1);
  return ios ? "ios" : "hidden";
}
