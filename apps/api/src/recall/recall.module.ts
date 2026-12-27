import {
  BadRequestException,
  Body,
  type CanActivate,
  ConflictException,
  Controller,
  type ExecutionContext,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Optional,
  Param,
  ServiceUnavailableException,
  Post,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { signRecallHandoff, verifyRecallRequest } from "@dosinex/shared/recall-token";
import type { Request } from "express";
import { z } from "zod";
import { CurrentCaller, type Caller } from "../auth/service-auth.js";
import { initializeTransaction, PaystackError, verifyTransaction, type Verification } from "../billing/paystack.js";
import { AppConfig, usablePaystackKey } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { MailError, type Mailer, MailerService } from "../email/mailer.js";
import { RecallAccounts } from "./accounts.service.js";
import { Letter, recallEmail } from "./letters.js";
import { RecallService } from "./recall.service.js";

/** Lets in Dosinex Recall's servers only, asking for one signed-in person. Without the shared secret this is a 404. */
@Injectable()
export class RecallGuard implements CanActivate {
  constructor(@Inject(AppConfig) private readonly config: AppConfig) {}
  canActivate(ctx: ExecutionContext): boolean {
    const secret = this.config.env.RECALL_SHARED_SECRET;
    if (!secret) throw new NotFoundException();
    const req = ctx.switchToHttp().getRequest<Request & { caller?: Caller }>();
    const header = req.headers.authorization ?? "";
    const who = verifyRecallRequest(header.startsWith("Bearer ") ? header.slice(7) : "", secret);
    if (!who) throw new UnauthorizedException();
    req.caller = who;
    return true;
  }
}

const found = <T>(value: T | null): T => {
  if (value === null) throw new NotFoundException();
  return value;
};

@Controller("v1/recall")
@UseGuards(RecallGuard)
export class RecallController {
  private readonly recall: RecallService;
  constructor(@Inject(DB) db: Db) {
    this.recall = new RecallService(db);
  }
  @Get("me/cvs") list(@CurrentCaller() me: Caller) {
    return this.recall.list(me.email);
  }
  @Get("me/cvs/:id") async cv(@CurrentCaller() me: Caller, @Param("id") id: string) {
    return found(await this.recall.cv(me.email, id));
  }
  @Get("pages/:slug") async page(@Param("slug") slug: string) {
    return found(await this.recall.published(slug));
  }
}

const State = z.string().regex(/^[A-Za-z0-9_-]{20,100}$/);
const SignIn = z.object({ password: z.string().min(1).max(128), state: State });
const SignUp = z.object({
  password: z.string().min(10).max(128),
  name: z.string().trim().min(2).max(120),
  state: State,
  /** Recall checked a code it emailed to this person. */
  confirmed: z.boolean().default(false),
});

/**
 * Recall's own sign-in and sign-up pages. Whose account it is comes from the signed request, never from the body, and
 * the answer is the same one-use pass a person gets by coming through Dosinex.
 */
@Controller("v1/recall/accounts")
@UseGuards(RecallGuard)
export class RecallAccountsController {
  private readonly accounts: RecallAccounts;
  constructor(
    @Inject(DB) db: Db,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {
    this.accounts = new RecallAccounts(db);
  }
  @Post("sign-in") @HttpCode(200) async signIn(@CurrentCaller() me: Caller, @Body() body: unknown) {
    const { password, state } = checked(SignIn, body);
    const found = await this.accounts.check(me.email, password);
    // Not a 401: that would read as "this server may not ask".
    return { pass: found && this.pass(me.email, found.name, state) };
  }
  @Post("sign-up") @HttpCode(200) async signUp(@CurrentCaller() me: Caller, @Body() body: unknown) {
    const { password, name, state, confirmed } = checked(SignUp, body);
    const open =
      (await this.accounts.create(me.email, password)) ||
      (confirmed
        ? await this.accounts.chooseForRecall(me.email, password)
        : (await this.accounts.check(me.email, password)) !== null);
    if (!open) throw new ConflictException();
    return { pass: this.pass(me.email, name, state) };
  }
  private pass(email: string, name: string, state: string): string {
    return signRecallHandoff({ email, name, state, secret: this.config.env.RECALL_SHARED_SECRET! });
  }
}
function checked<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const r = schema.safeParse(body);
  // Never says what was sent: it holds a password.
  if (!r.success) throw new BadRequestException();
  return r.data;
}

/** Recall's payments. Its own database keeps them; this only carries them to Paystack, so there is one key to look after. */
export const RECALL_REFERENCE = /^rcl_[a-z0-9]{32}$/;
const PayInput = z.object({
  reference: z.string().regex(RECALL_REFERENCE),
  amountKobo: z.number().int().min(10_000).max(100_000_000),
  back: z.url({ protocol: /^https?$/ }).max(500),
});
const CheckInput = PayInput.pick({ reference: true });
export const PAYSTACK_FETCH = Symbol("PAYSTACK_FETCH");

@Controller("v1/recall/payments")
@UseGuards(RecallGuard)
export class RecallPaymentsController {
  private readonly secret: string | undefined;
  private readonly deps: { fetch?: typeof fetch };
  constructor(@Inject(AppConfig) { env }: AppConfig, @Optional() @Inject(PAYSTACK_FETCH) send?: typeof fetch) {
    this.secret = usablePaystackKey(env.NODE_ENV, env.PAYSTACK_SECRET_KEY, env.PAYSTACK_ALLOW_TEST_KEY);
    this.deps = send ? { fetch: send } : {};
  }
  /** Opens Paystack's page. Any answer but these two means nobody knows, and Recall keeps the payment open. */
  @Post() @HttpCode(200) async start(
    @CurrentCaller() me: Caller,
    @Body() body: unknown,
  ): Promise<{ url: string } | { refused: "off" | "provider" }> {
    const { reference, amountKobo, back } = checked(PayInput, body);
    if (!this.secret) return { refused: "off" };
    try {
      const url = await initializeTransaction(
        this.secret,
        { email: me.email, amountKobo, reference, callbackUrl: back, metadata: { product: "recall" } },
        this.deps,
      );
      return { url };
    } catch (err) {
      console.error("[recall] checkout could not start:", err instanceof Error ? err.message : err);
      if (err instanceof PaystackError && err.kind === "rejected") return { refused: "provider" };
      throw new ServiceUnavailableException();
    }
  }
  @Post("check") @HttpCode(200) async check(@Body() body: unknown): Promise<Verification> {
    const { reference } = checked(CheckInput, body);
    if (!this.secret) throw new ServiceUnavailableException();
    try {
      return await verifyTransaction(this.secret, reference, this.deps);
    } catch (err) {
      // Paystack says "not found" for a page that was opened and left. That is not a no: it may still be paid.
      console.error("[recall] check failed:", err instanceof Error ? err.message : err);
      throw new ServiceUnavailableException();
    }
  }
}

/**
 * Recall's emails to its people. Recall decides who is due what and remembers it; this writes the words and sends them.
 * It only takes figures and dates, never text, and only for someone with a Dosinex account, so it cannot be used to
 * send anything else to anyone else.
 */
@Controller("v1/recall/letters")
@UseGuards(RecallGuard)
export class RecallLettersController {
  private readonly accounts: RecallAccounts;
  constructor(
    @Inject(DB) db: Db,
    @Inject(AppConfig) private readonly config: AppConfig,
    @Inject(MailerService) private readonly mailer: Mailer,
  ) {
    this.accounts = new RecallAccounts(db);
  }
  /** Any answer but these means nobody knows, and Recall asks again with the same id. */
  @Post() @HttpCode(200) async send(
    @CurrentCaller() me: Caller,
    @Body() body: unknown,
  ): Promise<{ state: "sent" | "off" | "refused" }> {
    const letter = checked(Letter, body);
    // An invitation goes to someone who may have no account yet. Recall limits how many one person can send.
    if (letter.kind !== "shared" && !(await this.accounts.known(me.email))) return { state: "refused" };
    const content = recallEmail(letter, this.config.env.RECALL_URL);
    try {
      return { state: await this.mailer.send({ to: me.email, key: `recall-${letter.id}`, ...content }) };
    } catch (err) {
      console.error(`[recall] ${letter.kind} email failed:`, err instanceof Error ? err.message : "unknown");
      if (err instanceof MailError && err.refused) return { state: "refused" };
      throw new ServiceUnavailableException();
    }
  }
}

@Module({
  controllers: [RecallController, RecallAccountsController, RecallPaymentsController, RecallLettersController],
  providers: [RecallGuard, MailerService],
})
export class RecallModule {}
