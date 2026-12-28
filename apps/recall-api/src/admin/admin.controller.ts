import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from "@nestjs/common";
import { AdminOnly } from "../auth/auth.js";
import { HoursService } from "../hours/hours.service.js";
import { LettersService } from "../letters/letters.service.js";
import { PassesService } from "../passes/passes.service.js";
import { readId } from "../problem.js";
import { AdminService } from "./admin.service.js";

/**
 * Open only to Dosinex's own server, with a one-minute signed token that names the admin. Dosinex checks the admin's
 * role and code before it asks, and writes what they did in its admin history.
 */
@AdminOnly()
@Controller("v1/admin")
export class AdminController {
  constructor(
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(PassesService) private readonly passes: PassesService,
    @Inject(LettersService) private readonly letters: LettersService,
    @Inject(HoursService) private readonly hours: HoursService,
  ) {}
  @Get("counts") counts() {
    return this.admin.counts();
  }
  @Get("emails") emails(@Query() query: unknown) {
    return this.letters.list(query);
  }
  @Post("emails/:id/again") @HttpCode(200) again(@Param("id") id: string) {
    return this.letters.again(readId(id));
  }
  /** The daily job asks for this, so reminders go out even when nobody has opened Recall all day. */
  @Post("emails/send-due") @HttpCode(200) sendDue() {
    return this.letters.sendDue();
  }
  @Get("summary") summary(@Query() query: unknown) {
    return this.admin.summary(query);
  }
  @Get("people") people(@Query() query: unknown) {
    return this.admin.people(query);
  }
  @Post("people") invite(@Body() body: unknown) {
    return this.admin.invite(body);
  }
  @Get("people/:id") person(@Param("id") id: string) {
    return this.admin.person(readId(id));
  }
  @Post("people/:id/access") @HttpCode(200) access(@Param("id") id: string, @Body() body: unknown) {
    return this.admin.access(readId(id), body);
  }
  @Post("people/:id/sign-out") @HttpCode(200) signOut(@Param("id") id: string) {
    return this.admin.signOut(readId(id));
  }
  @Post("people/:id/refill") @HttpCode(200) refill(@Param("id") id: string) {
    return this.admin.refill(readId(id));
  }
  @Post("people/:id/videos/clear") @HttpCode(200) clearVideos(@Param("id") id: string) {
    return this.admin.clearVideos(readId(id));
  }
  @Post("people/:id/passes") givePass(@Param("id") id: string, @Body() body: unknown) {
    return this.admin.givePass(readId(id), body);
  }
  @Post("people/:id/passes/:pass/end") @HttpCode(200) endPass(@Param("id") id: string, @Param("pass") pass: string) {
    return this.admin.endPass(readId(id), readId(pass));
  }
  @Get("income") income(@Query() query: unknown) {
    return this.admin.income(query);
  }
  @Get("payments") payments(@Query() query: unknown) {
    return this.admin.payments(query);
  }
  /** Asks Paystack again. Also how Paystack's own message, which goes to Dosinex, reaches the pass. */
  @Post("payments/check") @HttpCode(200) check(@Body() body: unknown) {
    return this.admin.checkPayment(body);
  }
  @Post("payments/untold") @HttpCode(200) untold() {
    return this.passes.untold();
  }
  @Get("shares") shares(@Query() query: unknown) {
    return this.hours.list(query);
  }
  @Post("shares/:id/stop") @HttpCode(200) stopShare(@Param("id") id: string) {
    return this.hours.stopFor(readId(id));
  }
  @Post("answers/try") @HttpCode(200) tryAnswer(@Body() body: unknown) {
    return this.admin.tryAnswer(body);
  }
  @Get("settings") settings() {
    return this.admin.readSettings();
  }
  @Put("settings") save(@Body() body: unknown) {
    return this.admin.saveSettings(body);
  }
}
