import { headers } from "next/headers";

/** The mark the desktop app adds to its own requests (apps/recall-desktop/src/main.ts). */
export const APP_MARK = /\bDosinexRecallApp\/\d/;

/**
 * Whether this page is shown in the desktop app. The app is only for starting a call and practising, so its pages have
 * no menu. Anyone can send the mark; all it changes is the frame around the page.
 */
export async function inDesktopApp(): Promise<boolean> {
  return APP_MARK.test((await headers()).get("user-agent") ?? "");
}
