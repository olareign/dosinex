import { describe, expect, it } from "vitest";
import { homeCurrency, say } from "./money";

it("writes prices the way people read them", () => {
  expect([say("usd", 400), say("usd", 900 / 7), say("usd", 0)]).toEqual(["$4", "$1.29", "$0"]);
  expect([say("ngn", 450_000), say("ngn", 2_300_000 / 30)]).toEqual(["₦4,500", "₦767"]);
});

describe("which money prices start in", () => {
  it("is naira in Nigeria and dollars anywhere else, or when nobody knows", () => {
    expect(["NG", "ng", "GB", "US", "", null].map(homeCurrency)).toEqual(["ngn", "ngn", "usd", "usd", "usd", "usd"]);
  });
});
