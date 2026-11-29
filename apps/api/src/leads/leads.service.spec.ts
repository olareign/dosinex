import type { Db } from "@dosinex/shared";
import { describe, expect, it } from "vitest";
import { LeadsService } from "./leads.service.js";

/** Records every query; answers from a small table of canned rows. */
function fakeDb(
  answer: (text: string, params: readonly unknown[]) => unknown[],
): Db & { calls: [string, readonly unknown[]][] } {
  const calls: [string, readonly unknown[]][] = [];
  return {
    calls,
    async query<T>(text: string, params: readonly unknown[] = []) {
      calls.push([text, params]);
      return answer(text, params) as T[];
    },
    batch: async () => undefined,
  };
}

const row = {
  id: "6a1f5d1e-0c7b-4f2a-9a1b-2c3d4e5f6a7b",
  name: "Ada",
  email: "ada@x.com",
  company: null,
  message: "Hi",
  read: false,
  created_at: "2026-11-29T10:00:00Z",
};

describe("leads", () => {
  it("finds the page from the email, never from the caller", async () => {
    const db = fakeDb((t) => (t.includes("from users") ? [{ slug: "ada" }] : []));
    expect(await new LeadsService(db).slugFor("ada@x.com")).toBe("ada");
    expect(db.calls[0][1]).toEqual(["ada@x.com"]);
  });
  it("pages the list with totals, newest first, scoped to the page", async () => {
    const db = fakeDb((t) => (t.includes("count(*)") ? [{ n: "45" }] : [row]));
    const page = await new LeadsService(db).list("ada", 3, 20);
    expect(page).toMatchObject({ total: 45, page: 3, pageSize: 20, totalPages: 3 });
    expect(page.items[0]).toEqual({
      id: row.id,
      name: "Ada",
      email: "ada@x.com",
      message: "Hi",
      read: false,
      createdAt: "2026-11-29T10:00:00.000Z",
    });
    const [sql, params] = db.calls[1];
    expect(sql).toContain("where slug = $1");
    expect(params).toEqual(["ada", 20, 40]);
  });
  it("reports one page when there are none", async () => {
    const db = fakeDb((t) => (t.includes("count(*)") ? [{ n: "0" }] : []));
    expect((await new LeadsService(db).list("ada", 1, 20)).totalPages).toBe(1);
  });
  it("marks one read only on its own page, and refuses a malformed id without asking the database", async () => {
    const db = fakeDb(() => []);
    const s = new LeadsService(db);
    expect(await s.markRead("ada", "not-a-uuid")).toBe(false);
    expect(db.calls).toHaveLength(0);
    expect(await s.markRead("ada", row.id)).toBe(false);
    expect(db.calls[0][1]).toEqual(["ada", row.id]);
  });
});
