import type { Db } from "@dosinex/shared";
import { describe, expect, it, vi } from "vitest";
import type { Mailer } from "../email/mailer.js";
import { sendDueReminders } from "./send-reminders.js";

const due = (slug: string) => ({
  id: `inv-${slug}`,
  slug,
  title: "Backend test",
  closes_at: "2026-12-01T10:00:00.000Z",
  name: "Tolu",
  company: "Acme",
});

/** A database that returns the claimed invites for the update and an owner for each known page address. */
function fakeDb(claimed: ReturnType<typeof due>[], owners: Record<string, string>): Db & { sql: string[] } {
  const sql: string[] = [];
  return {
    sql,
    async query<T>(text: string, params: readonly unknown[] = []) {
      sql.push(text);
      if (text.includes("update assessment_invites")) return claimed as T[];
      const email = owners[params[0] as string];
      return (email ? [{ email }] : []) as T[];
    },
    batch: async () => undefined,
  };
}

describe("reminder sweep", () => {
  it("emails each claimed person once, with a link to their assessments", async () => {
    const send = vi.fn<Mailer["send"]>().mockResolvedValue("sent");
    const db = fakeDb([due("ada")], { ada: "ada@example.com" });
    expect(await sendDueReminders(db, { send }, "https://dosinex.com")).toBe(1);
    expect(send.mock.calls[0][0].to).toBe("ada@example.com");
    expect(send.mock.calls[0][0].text).toContain("https://dosinex.com/dashboard/assessments");
    // Claimed before anything is sent: the first statement is the claiming update.
    expect(db.sql[0]).toContain("set reminded_at");
  });
  it("never emails demo people or pages with no owner", async () => {
    const send = vi.fn<Mailer["send"]>().mockResolvedValue("sent");
    const db = fakeDb([due("demo-ada"), due("gone")], {});
    expect(await sendDueReminders(db, { send }, "https://dosinex.com")).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
  it("keeps going when one email fails", async () => {
    const send = vi.fn<Mailer["send"]>().mockRejectedValueOnce(new Error("503")).mockResolvedValue("sent");
    const db = fakeDb([due("ada"), due("bo")], { ada: "ada@example.com", bo: "bo@example.com" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await sendDueReminders(db, { send }, "https://dosinex.com")).toBe(1);
  });
  it("counts nothing as sent while email is off", async () => {
    const send = vi.fn<Mailer["send"]>().mockResolvedValue("off");
    const db = fakeDb([due("ada")], { ada: "ada@example.com" });
    expect(await sendDueReminders(db, { send }, "https://dosinex.com")).toBe(0);
  });
});
