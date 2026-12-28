/*
 * The apps a person downloads. The files sit in a release of this repository, made by `pack --all` in apps/recall-desktop
 * (docs/recall-desktop.md). `pack --all` writes the version and the fingerprint here.
 */
export const DOWNLOADS_VERSION = "0.1.8";
/** The SHA-256 of the Windows setup program. Empty for a version whose app cannot be updated by itself. */
export const WINDOWS_SHA256 = "8f39ecc6484618ef4f7cae5fef18ff8846d7690d9be4ef50048d0deed1557259";
/** The only place the app takes a new version of itself from. */
export const APP_FILES = "https://github.com/olareign/dosinex/releases/download/";
const FROM = `${APP_FILES}recall-apps-${DOWNLOADS_VERSION}`;
export const DOWNLOADS = {
  macApple: `${FROM}/Dosinex-Recall-Mac-Apple.dmg`,
  macIntel: `${FROM}/Dosinex-Recall-Mac-Intel.dmg`,
  windows: `${FROM}/Dosinex-Recall-Setup.exe`,
} as const;
/** What the desktop app is told when it asks for a newer version. `windows`: what it may install by itself. */
export type AppRelease = { version: string; windows: { url: string; sha256: string } | null };
export const appRelease = (): AppRelease => ({
  version: DOWNLOADS_VERSION,
  windows: WINDOWS_SHA256 ? { url: DOWNLOADS.windows, sha256: WINDOWS_SHA256 } : null,
});
/** True once Apple and Microsoft have checked the app. */
export const PUBLISHED = { desktop: false } as const;
