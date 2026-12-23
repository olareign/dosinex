import type { OpenDoor } from "@dosinex/recall";
import { Body, Controller, Delete, Get, HttpCode, Inject, Post } from "@nestjs/common";
import { DemoService } from "../demo/demo.service.js";
import { type Account, AuthService, BeforeSignIn, Me, Token } from "./auth.js";

@Controller("v1")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(DemoService) private readonly demo: DemoService,
  ) {}
  @BeforeSignIn() @Post("auth/handoff") handoff(@Body() body: { token?: unknown; state?: unknown }) {
    return this.auth.handoff(body?.token, body?.state);
  }
  @BeforeSignIn() @Post("auth/ask") ask(@Body() body: { token?: unknown }) {
    return this.auth.ask(body?.token);
  }
  @BeforeSignIn() @Get("open") async open(): Promise<OpenDoor> {
    return { demo: await this.demo.isOpen() };
  }
  @BeforeSignIn() @Post("auth/demo") enterDemo() {
    return this.demo.enter();
  }
  @Delete("auth/session") @HttpCode(204) signOut(@Token() token: string) {
    return this.auth.close(token);
  }
  @Post("demo/reset") reset(@Me() me: Account) {
    return this.demo.reset(me);
  }
}
