import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminRole } from "@dosinex/shared";
import { DEFAULT_RECALL_SETTINGS } from "@dosinex/recall/admin";

const people = vi.fn();
const role: { now: AdminRole } = { now: "owner" };
vi.mock("@/lib/recall-admin", () => ({
  recallAdmin: () => ({ people }),
  fromRecall: async (job: Promise<unknown>) => ({ data: await job }),
}));
vi.mock("@/app/(platform)/admin/recall-actions", () => ({
  recallAccessAction: vi.fn(),
  inviteToRecallAction: vi.fn(),
  saveRecallSettingsAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => "/" }));

const { PeopleList } = await import("./PeopleList");
const { RecallSettingsForm } = await import("./SettingsForm");
const person = {
  id: "0b9b1c8e-0000-4000-8000-000000000001",
  email: "zainab@example.com",
  name: "Zainab Bello",
  status: "waiting",
  askedAt: "2026-12-24T10:00:00Z",
  lastSeenAt: null,
  practicesThisWeek: 0,
};
const page = (items: unknown[]) => ({ items, total: items.length, page: 1, pageSize: 10, totalPages: 1 });
const show = async (props: { waiting?: true }, search = {}) =>
  renderToStaticMarkup(
    await PeopleList({
      admin: { role: role.now, email: "owner@example.com" },
      ...props,
      search: Promise.resolve(search),
    }),
  );

beforeEach(() => {
  people.mockReset();
  role.now = "owner";
});

describe("the waiting list", () => {
  it("shows who asked and lets an owner decide", async () => {
    people.mockResolvedValue(page([person]));
    const html = await show({ waiting: true }, { status: "free" });
    // The page is about waiting people whatever the address says.
    expect(people).toHaveBeenCalledWith(expect.objectContaining({ status: "waiting" }));
    for (const words of ["Waiting list", "Zainab Bello", "zainab@example.com", "Give access", "Not now", "Asked"])
      expect(html).toContain(words);
    expect(html).not.toContain("<select");
  });
  it("says so when nobody is waiting", async () => {
    people.mockResolvedValue(page([]));
    expect(await show({ waiting: true })).toContain("Nobody is waiting");
  });
  it("gives no decision to a role that may only look", async () => {
    role.now = "support";
    people.mockResolvedValue(page([person]));
    const html = await show({ waiting: true });
    expect(html).toContain("Zainab Bello");
    expect(html).not.toContain("Give access");
  });
});

it("keeps the switch for selling passes beside the prices, once", () => {
  const html = renderToStaticMarkup(<RecallSettingsForm saved={DEFAULT_RECALL_SETTINGS} version={0} />);
  expect(html.split("Selling passes").length - 1).toBeLessThanOrEqual(2);
  const passes = html.slice(html.indexOf("<h2>Passes</h2>"), html.indexOf("Daily limits"));
  expect(passes).toContain("<b>Selling passes</b>");
  expect(html.slice(html.indexOf("<h2>Features</h2>"))).not.toContain("<b>Selling passes</b>");
});
