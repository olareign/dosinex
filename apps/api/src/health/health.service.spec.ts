import type { Db } from "@dosinex/shared";
import { describe, expect, it } from "vitest";
import { checkHealth } from "./health.service.js";

const db = (up: boolean): Db => ({
  query: async () => {
    if (!up) throw new Error("down");
    return [];
  },
  batch: async () => undefined,
});

describe("health", () => {
  it("is ok with a database and no Redis configured", async () => {
    expect(await checkHealth(db(true), null)).toEqual({ status: "ok", db: "up", redis: "off" });
  });
  it("is down when the database does not answer", async () => {
    expect((await checkHealth(db(false), null)).status).toBe("down");
  });
  it("stays up but reports Redis when it is configured and silent", async () => {
    const redis = { ping: async () => Promise.reject(new Error("timeout")) };
    expect(await checkHealth(db(true), redis)).toEqual({ status: "ok", db: "up", redis: "down" });
  });
  it("connects a lazy Redis client before pinging it", async () => {
    let connected = false;
    const redis = { status: "wait", connect: async () => (connected = true), ping: async () => "PONG" };
    expect((await checkHealth(db(true), redis)).redis).toBe("up");
    expect(connected).toBe(true);
  });
});
