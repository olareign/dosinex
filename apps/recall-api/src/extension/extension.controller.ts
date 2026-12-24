import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { type Account, BeforeSignIn, ExtensionOnly, Me, Token } from "../auth/auth.js";
import { readId } from "../problem.js";
import { ExtensionService } from "./extension.service.js";

/** For the signed-in person: letting an extension in, seeing which are connected, and ending one. */
@Controller("v1/extension")
export class ExtensionLinksController {
  constructor(@Inject(ExtensionService) private readonly extension: ExtensionService) {}
  @Post("links") approve(@Me() me: Account, @Body() body: unknown) {
    return this.extension.approve(me, body);
  }
  @Get("links") links(@Me() me: Account) {
    return this.extension.links(me);
  }
  @Delete("links/:id") @HttpCode(204) end(@Me() me: Account, @Param("id") id: string) {
    return this.extension.end(me, readId(id));
  }
  @BeforeSignIn() @Post("token") redeem(@Body() body: unknown) {
    return this.extension.redeem(body);
  }
}

/** For the extension itself. This is the whole of what its token can do. */
@ExtensionOnly()
@Controller("v1/extension")
export class ExtensionController {
  constructor(@Inject(ExtensionService) private readonly extension: ExtensionService) {}
  @Get("cues") cues(@Me() me: Account) {
    return this.extension.cues(me);
  }
  @Delete("token") @HttpCode(204) signOut(@Token() token: string) {
    return this.extension.signOut(token);
  }
}
