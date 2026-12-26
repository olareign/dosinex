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
  status: "member",
  lastSeenAt: null,
  practicesThisWeek: 0,
};
const page = (items: unknown[]) => ({ items, total: items.length, page: 1, pageSize: 10, totalPages: 1 });
const show = async (search = {}) =>
  renderToStaticMarkup(
    await PeopleList({
      admin: { role: role.now, email: "owner@example.com" },
      search: Promise.resolve(search),
    }),
  );

beforeEach(() => {
  people.mockReset();
  role.now = "owner";
});

describe("the list of people", () => {
  it("shows who joined, and finds them by the status asked for", async () => {
    people.mockResolvedValue(page([person]));
    const html = await show({ status: "member" });
    expect(people).toHaveBeenCalledWith(expect.objectContaining({ status: "member" }));
    for (const words of ["Zainab Bello", "zainab@example.com", "Give free access"]) expect(html).toContain(words);
    expect(html).not.toMatch(/waiting/i);
  });
  it("says so when nobody is there yet", async () => {
    people.mockResolvedValue(page([]));
    expect(await show()).toContain("Nobody is in Recall yet");
  });
  it("offers no way to give access to a role that may only look", async () => {
    role.now = "support";
    people.mockResolvedValue(page([person]));
    const html = await show();
    expect(html).toContain("Zainab Bello");
    expect(html).not.toContain("Give free access");
  });
});

it("keeps the switch for selling passes beside the prices, once", () => {
  const html = renderToStaticMarkup(<RecallSettingsForm saved={DEFAULT_RECALL_SETTINGS} version={0} />);
  expect(html.split("Selling passes").length - 1).toBeLessThanOrEqual(2);
  const passes = html.slice(html.indexOf("<h2>Passes</h2>"), html.indexOf("Daily limits"));
  expect(passes).toContain("<b>Selling passes</b>");
  expect(html.slice(html.indexOf("<h2>Features</h2>"))).not.toContain("<b>Selling passes</b>");
});
