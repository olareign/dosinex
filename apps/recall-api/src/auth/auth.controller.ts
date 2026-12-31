import type { OpenDoor } from "@dosinex/recall";
import { passesOnSale } from "@dosinex/recall/admin";
import { AppInstalled } from "@dosinex/recall/install";
import { Body, Controller, Delete, Get, Headers, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { ConnectService } from "../connect/connect.service.js";
import { Database } from "../database/database.js";
import { DemoService } from "../demo/demo.service.js";
import { read } from "../problem.js";
import { SettingsService } from "../settings.js";
import { DesktopDoor } from "./desktop-door.js";
import { PasswordDoor } from "./password-door.js";
import { type Account, AuthService, BeforeSignIn, Me, Token } from "./auth.js";

@Controller("v1")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(DemoService) private readonly demo: DemoService,
    @Inject(PasswordDoor) private readonly passwords: PasswordDoor,
    @Inject(DesktopDoor) private readonly desktop: DesktopDoor,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(ConnectService) private readonly connect: ConnectService,
    @Inject(Database) private readonly db: Database,
  ) {}
  @BeforeSignIn() @Post("auth/handoff") handoff(@Body() body: { token?: unknown; state?: unknown }) {
    return this.auth.handoff(body?.token, body?.state);
  }
  @BeforeSignIn() @Post("auth/sign-in") signIn(@Body() body: unknown, @Headers("x-client-ip") ip?: string) {
    return this.passwords.signIn(body, ip);
  }
  @BeforeSignIn() @Post("auth/sign-up") signUp(@Body() body: unknown, @Headers("x-client-ip") ip?: string) {
    return this.passwords.signUp(body, ip);
  }
  @BeforeSignIn() @Post("auth/forgot") forgot(@Body() body: unknown, @Headers("x-client-ip") ip?: string) {
    return this.passwords.forgot(body, ip);
  }
  /** The desktop app signs in through the browser: its ask, the person's press of Open Recall, then the app's redeem. */
  @BeforeSignIn() @Post("auth/desktop/asks") desktopAsk(@Body() body: unknown) {
    return this.desktop.ask(body);
  }
  @Post("auth/desktop/asks/:id/approve") desktopApprove(@Me() me: Account, @Param("id") id: string) {
    return this.desktop.approve(me, id);
  }
  @BeforeSignIn() @Post("auth/desktop/redeem") @HttpCode(200) desktopRedeem(@Body() body: unknown) {
    return this.desktop.redeem(body);
  }
  @BeforeSignIn() @Get("open") async open(): Promise<OpenDoor> {
    const [demo, saved] = await Promise.all([this.demo.isOpen(), this.settings.read()]);
    return {
      demo,
      connect: await this.connect.isOpen(),
      passes: passesOnSale(saved.settings.passes),
      freePractices: saved.settings.freePractices,
      freeVideo: saved.settings.freeVideo,
      selling: saved.settings.features.passes,
      sharing: saved.settings.features.sharing,
      install: saved.settings.features.install,
      desktop: saved.settings.features.desktop,
    };
  }
  /** Counts a device that opened the app from its icon. The device made the id, so sending it again changes nothing. */
  @BeforeSignIn() @Post("open/app") @HttpCode(204) async installed(@Body() body: unknown) {
    const { id, device } = read(AppInstalled, body);
    await this.db.system((q) =>
      q.query("insert into app_installs (id, device) values ($1, $2) on conflict (id) do nothing", [id, device]),
    );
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
