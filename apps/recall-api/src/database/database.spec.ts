import { afterAll, beforeAll, expect, it } from "vitest";
import { startApp, type Harness } from "../testing/harness.js";

let h: Harness;
beforeAll(async () => void (h = await startApp()));
afterAll(() => h.close());

it("protects every table that belongs to an account with row-level security", async () => {
  const rows = await h.db.system((q) =>
    q.query<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity from pg_class c join pg_attribute a on a.attrelid = c.oid
       where a.attname = 'account_id' and c.relkind = 'r' and c.relnamespace = 'public'::regnamespace`,
    ),
  );
  // Sessions are read before anyone is known, and the app role has no access to them at all.
  expect(rows.filter((r) => !r.relrowsecurity).map((r) => r.relname)).toEqual(["sessions"]);
  expect(rows.length).toBeGreaterThan(8);
});

it("confines a query that forgot its where clause to one account", async () => {
  await h.signIn("ada@example.com");
  await h.signIn("ben@example.com");
  const ids = await h.db.system((q) => q.query<{ id: string }>("select id from accounts order by email"));
  const [ada, ben] = ids.map((r) => r.id) as [string, string];
  await h.db.as(ada, (q) =>
    q.query("insert into cues (account_id, title, basis, cards) values ($1, 'Mine', 'memory', '[]')", [ada]),
  );
  expect(await h.db.as(ben, (q) => q.query("select * from cues"))).toEqual([]);
  expect(await h.db.as(ben, (q) => q.query("delete from cues returning id"))).toEqual([]);
  await expect(
    h.db.as(ben, (q) =>
      q.query("insert into cues (account_id, title, basis, cards) values ($1, 'x', 'memory', '[]')", [ada]),
    ),
  ).rejects.toThrow();
  await expect(h.db.as(ben, (q) => q.query("select * from sessions"))).rejects.toThrow();
  expect(await h.db.as(ada, (q) => q.query("select title from cues"))).toEqual([{ title: "Mine" }]);
});
