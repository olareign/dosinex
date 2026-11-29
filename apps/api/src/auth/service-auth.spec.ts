import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { signServiceToken } from "@dosinex/shared/service-token";
import { describe, expect, it } from "vitest";
import type { AppConfig } from "../config/app-config.js";
import { ServiceAuthGuard } from "./service-auth.js";

const secret = "k".repeat(40);
const guard = new ServiceAuthGuard({ env: { INTERNAL_API_SECRET: secret } } as AppConfig);
const ctx = (authorization?: string) => {
  const req: Record<string, unknown> = { headers: authorization ? { authorization } : {} };
  return { req, ctx: { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext };
};

describe("service auth guard", () => {
  it("lets a signed request through and names the caller", () => {
    const { req, ctx: c } = ctx(`Bearer ${signServiceToken("Ada@x.com", secret)}`);
    expect(guard.canActivate(c)).toBe(true);
    expect(req.caller).toEqual({ email: "ada@x.com" });
  });
  it("refuses no token, a bad token and a token signed with another secret", () => {
    for (const h of [undefined, "Bearer junk", `Bearer ${signServiceToken("a@x.com", "z".repeat(40))}`, "Basic abc"])
      expect(() => guard.canActivate(ctx(h).ctx)).toThrow(UnauthorizedException);
  });
  it("refuses a token that names nobody", () => {
    expect(() => guard.canActivate(ctx(`Bearer ${signServiceToken("", secret)}`).ctx)).toThrow(UnauthorizedException);
  });
});
