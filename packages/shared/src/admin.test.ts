import { describe, expect, it } from "vitest";
import {
  ADMIN_CAPABILITIES,
  ADMIN_ROLES,
  AdminCode,
  AdminInvite,
  AdminPassword,
  can,
  type AdminRole,
} from "./admin.js";

const allowed = (role: AdminRole) => ADMIN_CAPABILITIES.filter((c) => can(role, c)).sort();

describe("the role rules", () => {
  it("gives an Owner everything", () => {
    expect(allowed("owner")).toEqual([...ADMIN_CAPABILITIES].sort());
  });

  // Written out in full: changing who can do what must change this test too.
  it("gives every other role exactly its own list", () => {
    expect(allowed("manager")).toEqual(
      [
        "activity.view",
        "assessments.close",
        "assessments.view",
        "content.remove",
        "content.view",
        "enquiries.view",
        "recall.access",
        "recall.help",
        "recall.open",
        "recall.view",
        "recruiters.suspend",
        "recruiters.view",
        "stats.view",
        "users.allowance",
        "users.open",
        "users.signout",
        "users.suspend",
        "users.view",
      ].sort(),
    );
    expect(allowed("support")).toEqual([
      "recall.help",
      "recall.open",
      "recall.view",
      "recruiters.view",
      "users.allowance",
      "users.open",
      "users.signout",
      "users.view",
    ]);
    expect(allowed("finance")).toEqual([
      "payments.check",
      "payments.view",
      "recall.usage",
      "recall.view",
      "referrals.pay",
      "referrals.view",
      "users.view",
    ]);
  });

  it("keeps the powers that matter most with the Owner alone", () => {
    for (const cap of [
      "team.manage",
      "history.view",
      "system.manage",
      "users.plan",
      "users.delete",
      "recall.manage",
    ] as const) {
      expect(ADMIN_ROLES.filter((r) => can(r, cap))).toEqual(["owner"]);
    }
  });
});

describe("the shared field checks", () => {
  it("tidies an invitation and refuses a made-up role", () => {
    expect(AdminInvite.parse({ name: " Sade Cole ", email: " Sade@Example.com ", role: "support" })).toEqual({
      name: "Sade Cole",
      email: "sade@example.com",
      role: "support",
    });
    expect(AdminInvite.safeParse({ name: "Sade", email: "sade@example.com", role: "root" }).success).toBe(false);
    expect(AdminInvite.safeParse({ name: "S", email: "nope", role: "support" }).success).toBe(false);
  });

  it("accepts six digits with a space, and nothing else", () => {
    expect(AdminCode.parse("123 456")).toBe("123456");
    for (const bad of ["", "12345", "1234567", "12345a"]) expect(AdminCode.safeParse(bad).success).toBe(false);
  });

  it("needs at least 12 characters in a password", () => {
    expect(AdminPassword.safeParse("elevenchars").success).toBe(false);
    expect(AdminPassword.safeParse("twelve chars").success).toBe(true);
  });
});
