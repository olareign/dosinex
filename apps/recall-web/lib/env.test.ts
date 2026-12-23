import { describe, expect, it } from "vitest";
import { clientIp } from "./api";
import { parseEnv } from "./env";

describe("settings", () => {
  it("names what is missing and never prints a value", () => {
    expect(() => parseEnv({})).toThrow(/RECALL_API_URL.*RECALL_WEB_SECRET/);
    expect(() => parseEnv({ RECALL_API_URL: "http://x.co", RECALL_WEB_SECRET: "tiny" })).toThrow(/^(?!.*tiny)/);
  });
});
describe("clientIp", () => {
  it("trusts only what our own host wrote", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
