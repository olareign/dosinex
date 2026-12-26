/*
 * The apps a person downloads. The files sit in a release of this repository, made by `pack --all` in apps/recall-desktop
 * (docs/recall-desktop.md). A new version means a new release and a new DOWNLOADS_VERSION.
 */
export const DOWNLOADS_VERSION = "0.1.3";
const FROM = `https://github.com/olareign/dosinex/releases/download/recall-apps-${DOWNLOADS_VERSION}`;
export const DOWNLOADS = {
  macApple: `${FROM}/Dosinex-Recall-Mac-Apple.dmg`,
  macIntel: `${FROM}/Dosinex-Recall-Mac-Intel.dmg`,
  windows: `${FROM}/Dosinex-Recall-Setup.exe`,
} as const;
/** True once Apple and Microsoft have checked the app. */
export const PUBLISHED = { desktop: false } as const;
