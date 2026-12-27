import { APP_FILES, DOWNLOADS_VERSION } from "@dosinex/recall/downloads";
import { expect, it, vi } from "vitest";
import { GET } from "./route";

const door = vi.hoisted(() => ({ desktop: true }));
vi.mock("@/lib/front-door", () => ({ frontDoor: () => Promise.resolve(door) }));

it("names the version people can get, and the Windows file only with its fingerprint", async () => {
  const told = (await (await GET()).json()) as { version: string; windows: { url: string; sha256: string } | null };
  expect(told.version).toBe(DOWNLOADS_VERSION);
  if (told.windows) {
    expect(told.windows.url.startsWith(APP_FILES)).toBe(true);
    expect(told.windows.sha256).toMatch(/^[0-9a-f]{64}$/);
  }
});
it("offers nothing while the desktop app is switched off", async () => {
  door.desktop = false;
  expect((await GET()).status).toBe(404);
});
