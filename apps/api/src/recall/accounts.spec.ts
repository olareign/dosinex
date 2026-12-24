import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { verifyPassword } from "@dosinex/shared/password";
import { beforeAll, describe, expect, it } from "vitest";
import type { AppConfig } from "../config/app-config.js";
import { testDb } from "../testing/pg.js";
import { RecallAccountsController } from "./recall.module.js";

const secret = "s".repeat(40);
const state = "t".repeat(32);
const at = (email: string) => ({ email }) as never;
const claims = (pass: string | null) => JSON.parse(Buffer.from(pass!.split(".")[0]!, "base64url").toString());

let db: Db;
let door: RecallAccountsController;
beforeAll(async () => {
  db = await testDb();
  door = new RecallAccountsController(db, { env: { RECALL_SHARED_SECRET: secret } } as unknown as AppConfig);
});
const up = (email: string, over: object = {}) =>
  door.signUp(at(email), { name: "Ada Obi", password: "a long password", state, ...over });

describe("accounts made and used from Recall", () => {
  it("makes an account that can sign in, with only a hash of the password kept", async () => {
    expect(claims((await up("ada@x.co")).pass)).toMatchObject({ aud: "recall-handoff", sub: "ada@x.co", state });
    const [row] = await db.query<{ password_hash: string }>("select password_hash from credentials");
    expect(row!.password_hash).not.toContain("a long password");
    expect(await verifyPassword("a long password", row!.password_hash)).toBe(true);
    const back = await door.signIn(at("ada@x.co"), { password: "a long password", state });
    expect(claims(back.pass).sub).toBe("ada@x.co");
  });
  it("answers null for a wrong password and for nobody", async () => {
    expect(await door.signIn(at("ada@x.co"), { password: "wrong", state })).toEqual({ pass: null });
    expect(await door.signIn(at("nobody@x.co"), { password: "wrong", state })).toEqual({ pass: null });
  });
  it("never takes over an account: one with a password, a page, a recruiter's, or the demo's", async () => {
    await db.query(
      "insert into users (id, email, slug, role, name, created_at) values ('p', 'page@x.co', 'page', 'engineer', 'P', now())",
    );
    await db.query(
      "insert into recruiters (email, name, company, created_at, trial_until) values ('rec@x.co', 'R', 'C', now(), now())",
    );
    for (const email of ["ada@x.co", "page@x.co", "rec@x.co", "professional@demo.dosinex.invalid"])
      await expect(up(email, { password: "someone else's" })).rejects.toThrow(ConflictException);
    expect(await door.signIn(at("ada@x.co"), { password: "someone else's", state })).toEqual({ pass: null });
  });
  it("lets only one of two sign-ups at once through", async () => {
    const both = await Promise.allSettled([
      up("two@x.co", { password: "first password" }),
      up("two@x.co", { password: "second password" }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  });
  it("refuses a short password, no name and a made-up state", async () => {
    for (const bad of [{ password: "short" }, { name: "" }, { state: "x" }])
      await expect(up("new@x.co", bad)).rejects.toThrow(BadRequestException);
  });
});
