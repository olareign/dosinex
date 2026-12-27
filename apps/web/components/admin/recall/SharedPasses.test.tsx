import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RecallShare } from "@dosinex/recall";
import type { AdminRole } from "@dosinex/shared";
import { DEFAULT_RECALL_SETTINGS } from "@dosinex/recall/admin";

const shares = vi.fn();
const settings = vi.fn();
const role: { now: AdminRole } = { now: "owner" };
vi.mock("@/lib/recall-admin", () => ({
  recallAdmin: () => ({ shares, settings }),
  fromRecall: async (job: Promise<unknown>) => ({ data: await job }),
}));
vi.mock("@/lib/admin-session", () => ({
  requireAdmin: async () => ({ role: role.now, email: "owner@example.com" }),
}));
vi.mock("@/lib/store", () => ({ outgoing: () => ({ counts: async () => ({ resend: 62 }) }) }));
vi.mock("@/app/(platform)/admin/recall-actions", () => ({
  shareEmailsAction: vi.fn(),
  stopRecallShareAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => "/" }));

const { default: SharedPasses } = await import("@/app/(platform)/admin/(console)/recall/shared/page");
const id = (n: number) => `0b9b1c8e-0000-4000-8000-00000000000${n}`;
const HOUR = 3600;
const pass: RecallShare = {
  passId: id(1),
  owner: { id: id(2), name: "Tobi Adeyemi", email: "tobi@example.com" },
  endsAt: "2027-01-24T09:00:00.000Z",
  running: true,
  sharedSeconds: 13 * HOUR,
  usedSeconds: 4320,
  places: 2,
  people: [
    {
      id: id(3),
      name: "Amina",
      state: "on",
      seconds: 10 * HOUR,
      usedSeconds: 4320,
      guest: { id: id(4), name: "Amina Bello", email: "amina@example.com" },
    },
    { id: id(5), name: "Grace", state: "waiting", seconds: 3 * HOUR, usedSeconds: 0, guest: null },
    { id: id(6), name: "Daniel", state: "stopped", seconds: 0, usedSeconds: 0, guest: null },
  ],
};
const on = { ...DEFAULT_RECALL_SETTINGS.features, passes: true };
const show = async (search = {}) => renderToStaticMarkup(await SharedPasses({ searchParams: Promise.resolve(search) }));

beforeEach(() => {
  role.now = "owner";
  shares.mockResolvedValue({ items: [pass], total: 1, page: 1, pageSize: 25, totalPages: 1 });
  settings.mockResolvedValue({ settings: { ...DEFAULT_RECALL_SETTINGS, features: on }, version: 3 });
});

describe("shared passes", () => {
  it("shows who shares, how much is used, and how many emails are left", async () => {
    const html = await show();
    for (const words of ["Tobi Adeyemi", "2 of 4", "13 h", "1 h 12 min", "62 of 100 emails sent today"])
      expect(html).toContain(words);
    // Their people show once the pass is opened.
    expect(html).not.toContain("Amina");
  });
  it("opens one pass, and offers to stop only what still runs", async () => {
    const html = await show({ open: id(1), q: "tobi" });
    expect(shares).toHaveBeenLastCalledWith(expect.objectContaining({ search: "tobi" }));
    for (const words of ["amina@example.com", "1 h 12 min used of 10 h", "Link not opened", "Stopped"])
      expect(html).toContain(words);
    expect(html.match(/aria-label="Stop sharing with/g)).toHaveLength(2);
  });
  it("gives a role that may only look no way to change anything", async () => {
    role.now = "support";
    const html = await show({ open: id(1) });
    expect(html).not.toContain("Switch invites by email");
  });
  it("says why nothing is shared while passes are not sold, and when nobody shares", async () => {
    settings.mockResolvedValue({ settings: DEFAULT_RECALL_SETTINGS, version: 3 });
    shares.mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 25, totalPages: 1 });
    const html = await show({ open: "not-an-id", sort: "nonsense" });
    expect(html).toContain("Sharing is off");
    expect(html).toContain("Nobody shares a pass yet.");
  });
});
