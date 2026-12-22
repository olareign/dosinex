import { describe, expect, it } from "vitest";
import { formatWhen, isDemoSlug, reminderEmail } from "./reminders.js";
import { splitStatements, readMigrations } from "./migrate.js";

const due = {
  inviteId: "i1",
  slug: "ada",
  title: "Backend <test>",
  closesAt: "2026-10-27T08:12:00.000Z",
  recruiterName: "Tolu",
  company: "Acme & Co",
};

describe("reminder email", () => {
  it("names who is waiting and when it closes, in WAT", () => {
    const m = reminderEmail(due, "https://dosinex.com/dashboard/assessments");
    expect(m.subject).toBe("Reminder: Backend <test> closes soon");
    expect(m.text).toContain("It closes 27 Oct 2026, 9:12 AM WAT.");
  });
  it("escapes what recruiters typed in the HTML copy", () => {
    const m = reminderEmail(due, "https://dosinex.com/x");
    expect(m.html).toContain("Acme &amp; Co");
    expect(m.html).toContain("Backend &lt;test&gt;");
    expect(m.html).not.toContain("<test>");
  });
  it("wears the Dosinex design, with the logo and a button to the assessments page", () => {
    const m = reminderEmail(due, "https://dosinex.com/dashboard/assessments");
    expect(m.html).toContain('src="https://dosinex.com/brand/dosinex-logo-email.png"');
    expect(m.html).toContain('href="https://dosinex.com/dashboard/assessments"');
  });
  it("formats midnight and noon without a 0 hour", () => {
    expect(formatWhen("2026-01-01T11:00:00.000Z")).toBe("1 Jan 2026, 12:00 PM WAT");
  });
  it("treats demo pages as nobody to email", () => {
    expect(isDemoSlug("demo-ada")).toBe(true);
    expect(isDemoSlug("ada-demo")).toBe(false);
  });
});

describe("migrations", () => {
  it("ships every migration as plain statements the runner can split", () => {
    const all = readMigrations();
    expect(all.length).toBeGreaterThan(0);
    for (const m of all) expect(splitStatements(m.sql).length).toBeGreaterThan(0);
  });
  it("refuses a migration that ends without a semicolon", () => {
    expect(() => splitStatements("create table x (id int)")).toThrow(/closing semicolon/);
  });
});
