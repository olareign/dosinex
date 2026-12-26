/*
 * The apps a person downloads. The files sit in a release of this repository, made by `pack --all` in apps/recall-desktop
 * (docs/recall-desktop.md). A new version means a new release and a new DOWNLOADS_VERSION.
 */
export const DOWNLOADS_VERSION = "0.1.0";
const FROM = `https://github.com/olareign/dosinex/releases/download/recall-apps-${DOWNLOADS_VERSION}`;
export const DOWNLOADS = {
  macApple: `${FROM}/Dosinex-Recall-Mac-Apple.zip`,
  macIntel: `${FROM}/Dosinex-Recall-Mac-Intel.zip`,
  windows: `${FROM}/Dosinex-Recall-Windows.zip`,
  extension: `${FROM}/Dosinex-Recall-Extension.zip`,
} as const;
/** True once Apple and Microsoft have checked the app, and once the browser stores list the extension. */
export const PUBLISHED = { desktop: false, extension: false } as const;
