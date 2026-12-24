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
  Param,
  Post,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { signRecallHandoff, verifyRecallRequest } from "@dosinex/shared/recall-token";
import type { Request } from "express";
import { z } from "zod";
import { CurrentCaller, type Caller } from "../auth/service-auth.js";
import { AppConfig } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { RecallAccounts } from "./accounts.service.js";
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
    const { password, name, state } = checked(SignUp, body);
    if (!(await this.accounts.create(me.email, password))) throw new ConflictException();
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

@Module({ controllers: [RecallController, RecallAccountsController], providers: [RecallGuard] })
export class RecallModule {}
