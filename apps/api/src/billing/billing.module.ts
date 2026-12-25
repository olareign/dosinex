import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpException,
  Inject,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import type { RawBodyRequest } from "@nestjs/common";
import type { Request } from "express";
import { CurrentCaller, ServiceAuthGuard, type Caller } from "../auth/service-auth.js";
import { AppConfig, usablePaystackKey } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { BillingService } from "./billing.service.js";
import { ChargeSuccess, isValidSignature } from "./paystack.js";

const REF = /^[A-Za-z0-9_-]{6,100}$/;
const MAX_WEBHOOK_BYTES = 64 * 1024;

function service(db: Db, config: AppConfig): BillingService {
  const { env } = config;
  return new BillingService(db, {
    secret: usablePaystackKey(env.NODE_ENV, env.PAYSTACK_SECRET_KEY, env.PAYSTACK_ALLOW_TEST_KEY),
    webUrl: env.PUBLIC_WEB_URL,
  });
}

/** The signed-in person's checkouts and payments. */
@Controller("v1/me/billing")
@UseGuards(ServiceAuthGuard)
export class MyBillingController {
  private readonly billing: BillingService;
  private readonly paymentsOn: boolean;
  constructor(@Inject(DB) db: Db, @Inject(AppConfig) config: AppConfig) {
    this.billing = service(db, config);
    this.paymentsOn = Boolean(
      usablePaystackKey(config.env.NODE_ENV, config.env.PAYSTACK_SECRET_KEY, config.env.PAYSTACK_ALLOW_TEST_KEY),
    );
  }

  @Post("checkout")
  @HttpCode(200)
  checkout(@CurrentCaller() caller: Caller, @Body() body: { product?: unknown } = {}) {
    return this.billing.checkout(caller.email, body?.product);
  }

  @Get("payments")
  async history(@CurrentCaller() caller: Caller, @Query("limit") limit?: string) {
    const n = Math.min(50, Math.max(1, Number.parseInt(limit ?? "10", 10) || 10));
    return { items: await this.billing.history(caller.email, n), paymentsOn: this.paymentsOn };
  }

  /** What the person is on now, for the tag on their dashboard. */
  @Get("plan")
  async plan(@CurrentCaller() caller: Caller) {
    return { tag: await this.billing.plan(caller.email) };
  }

  /** One paid payment as a receipt. Someone else's, a missing one and an unpaid one all answer 404. */
  @Get("payments/:reference/receipt")
  async receipt(@CurrentCaller() caller: Caller, @Param("reference") reference: string) {
    const receipt = REF.test(reference) ? await this.billing.receipt(caller.email, reference) : null;
    if (!receipt) throw new NotFoundException();
    return receipt;
  }

  /** Settles the caller's own checkout after Paystack sends them back. Someone else's reference answers 404. */
  @Post("payments/:reference/settle")
  @HttpCode(200)
  async settle(@CurrentCaller() caller: Caller, @Param("reference") reference: string) {
    if (!REF.test(reference) || !(await this.billing.own(caller.email, reference))) throw new NotFoundException();
    return this.billing.settle(reference);
  }
}

/**
 * Paystack's webhook, forwarded by the web app with the exact bytes and signature it received. The signature is
 * checked over those bytes before anything is parsed, and the event's own amount is never trusted: settling asks
 * Paystack directly. Signed events answer 200 so Paystack does not retry; "still pending" answers 503 so it does.
 */
@Controller("v1/billing")
export class PaystackWebhookController {
  private readonly billing: BillingService;
  private readonly secret: string | undefined;
  constructor(@Inject(DB) db: Db, @Inject(AppConfig) config: AppConfig) {
    this.billing = service(db, config);
    this.secret = usablePaystackKey(
      config.env.NODE_ENV,
      config.env.PAYSTACK_SECRET_KEY,
      config.env.PAYSTACK_ALLOW_TEST_KEY,
    );
  }

  @Post("paystack-webhook")
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>, @Headers("x-paystack-signature") signature?: string) {
    if (!this.secret) throw new HttpException("Payments are off", 503);
    const raw = req.rawBody;
    if (!raw) throw new HttpException("No body", 400);
    if (raw.length > MAX_WEBHOOK_BYTES) throw new HttpException("Too large", 413);
    const text = raw.toString("utf8");
    if (!isValidSignature(this.secret, text, signature ?? null)) throw new HttpException("Bad signature", 401);
    let event: unknown;
    try {
      event = JSON.parse(text);
    } catch {
      throw new HttpException("Not JSON", 400);
    }
    const charge = ChargeSuccess.safeParse(event);
    if (!charge.success) return { state: "ignored" };
    const { reference } = charge.data.data;
    // A Recall pass is kept in Recall's own database. The web app takes it there.
    if (reference.startsWith("rcl_")) return { state: "recall", reference };
    const result = await this.billing.settle(reference);
    if (result.state === "pending") throw new HttpException(result, 503);
    return result;
  }
}

@Module({ controllers: [MyBillingController, PaystackWebhookController] })
export class BillingModule {}
