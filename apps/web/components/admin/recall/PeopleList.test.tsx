import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminRole } from "@dosinex/shared";
import { DEFAULT_RECALL_SETTINGS, RECALL_FEATURE_LABEL, RECALL_FEATURES } from "@dosinex/recall/admin";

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
  it("shows the colour of a pass, and finds people by it", async () => {
    people.mockResolvedValue(
      page([
        { ...person, tier: "Gold", given: true },
        { ...person, id: "2", tier: null },
      ]),
    );
    const html = await show({ pass: "gold" });
    expect(people).toHaveBeenCalledWith(expect.objectContaining({ pass: "gold" }));
    expect(html).toContain('data-tier="gold">Gold<');
    expect(html).toContain('data-label="Pass">None<');
    await show({ pass: "platinum" });
    expect(people).toHaveBeenLastCalledWith(expect.objectContaining({ pass: undefined }));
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

describe("plans and features", () => {
  const html = (saved = DEFAULT_RECALL_SETTINGS) =>
    renderToStaticMarkup(<RecallSettingsForm saved={saved} version={0} />);
  it("shows every feature with a switch, and says what turning one off did", () => {
    const page = html();
    for (const name of RECALL_FEATURES)
      expect(page).toContain(`<b>${RECALL_FEATURE_LABEL[name].label.replace("&", "&amp;")}</b>`);
    expect(page).toContain("Off. It cannot be downloaded or updated.");
    expect(page).not.toContain("Off. People type their answers");
  });
  it("locks a feature whose other half is off, and says which one it needs", () => {
    const { features } = DEFAULT_RECALL_SETTINGS;
    const page = html({ ...DEFAULT_RECALL_SETTINGS, features: { ...features, live: false } });
    expect(page).toContain("Needs Live calls to be on.");
    // Screenshots on a call, and a CV for each call.
    expect(page.split('disabled=""').length).toBe(html().split('disabled=""').length + 2);
  });
  it("gives every pass its hours, its practices and its own switch, and there are only three", () => {
    const page = html();
    expect(page).not.toMatch(/90.days?/);
    for (const days of [1, 7, 30]) {
      expect(page).toContain(`Live hours in the ${days}-day pass`);
      expect(page).toContain(`Practices in the ${days}-day pass`);
      expect(
        page.match(new RegExp(`<input[^>]*aria-label="${days}-day pass on sale"[^>]*>`))![0].includes("checked"),
      ).toBe(true);
    }
  });
  it("lets the length, downloads and online space of every plan be changed, the free one included", () => {
    const page = html();
    for (const [at, name, minutes, downloads, space] of [
      ["freeVideo", "Free", 3, 1, 100],
      ["passes.0", "Bronze, 1 day", 10, 3, 200],
      ["passes.1", "Silver, 7 days", 15, 8, 500],
      ["passes.2", "Gold, 30 days", 20, 20, 1000],
    ] as const) {
      expect(page).toContain(`Longest video in minutes, ${name}`);
      for (const [key, n] of [
        ["videoMinutes", minutes],
        ["videoDownloads", downloads],
        ["videoSpaceMb", space],
      ] as const)
        expect(page.match(new RegExp(`<input[^>]*id="${at}\\.${key}"[^>]*>`))![0]).toContain(`value="${n}"`);
    }
  });
  it("keeps the selling switch beside the prices, and the limits that Usage links to", () => {
    const page = html();
    expect(page.slice(page.indexOf('id="panel-passes"'), page.indexOf('id="panel-limits"'))).toContain(
      "Selling passes",
    );
    for (const id of ["videos", "cap"]) expect(page.slice(page.indexOf('id="panel-limits"'))).toContain(`id="${id}"`);
  });
});
