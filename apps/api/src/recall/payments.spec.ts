import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config/app-config.js";
import { RecallPaymentsController } from "./recall.module.js";

const reference = `rcl_${"a".repeat(32)}`;
const back = `https://recall.test/plan?reference=${reference}`;
const me = { email: "ada@x.co" } as never;
const door = (send: typeof fetch, key: string | undefined = "sk_live_x") =>
  new RecallPaymentsController(
    { env: { NODE_ENV: "production", PAYSTACK_SECRET_KEY: key } } as unknown as AppConfig,
    send,
  );
const answers = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));
const input = { reference, amountKobo: 450_000, back };

describe("Recall's payments, carried to Paystack", () => {
  it("opens Paystack's page for exactly what Recall asked", async () => {
    const send = answers(200, {
      status: true,
      data: { authorization_url: "https://checkout.paystack.com/x", reference },
    });
    expect(await door(send).start(me, input)).toEqual({ url: "https://checkout.paystack.com/x" });
    expect(JSON.parse(send.mock.calls[0]![1]!.body as string)).toMatchObject({
      email: "ada@x.co",
      amount: 450_000,
      currency: "NGN",
      reference,
      callback_url: back,
    });
  });
  it("says payments are off without a key, and never uses a test key in production", async () => {
    const send = answers(200, {});
    expect(await door(send, "").start(me, input)).toEqual({ refused: "off" });
    expect(await door(send, "sk_test_x").start(me, input)).toEqual({ refused: "off" });
    expect(send).not.toHaveBeenCalled();
  });
  it("tells a refusal from not knowing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await door(answers(400, { message: "no" })).start(me, input)).toEqual({ refused: "provider" });
    await expect(door(answers(502, {})).start(me, input)).rejects.toThrow(ServiceUnavailableException);
    await expect(door(answers(404, { message: "not found" })).check({ reference })).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
  it("refuses another product's reference, a silly amount and an address that is not a page", async () => {
    const send = answers(200, {});
    for (const bad of [{ reference: "dsx_1" }, { amountKobo: 1 }, { amountKobo: 1.5 }, { back: "javascript:x" }])
      await expect(door(send).start(me, { ...input, ...bad })).rejects.toThrow(BadRequestException);
    await expect(door(send).check({ reference: "dsx_1" })).rejects.toThrow(BadRequestException);
    expect(send).not.toHaveBeenCalled();
  });
});
