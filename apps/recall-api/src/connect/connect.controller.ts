import type { ConnectAsk, ConnectGo, Connections } from "@dosinex/recall";
import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { ConnectService } from "./connect.service.js";

@Controller("v1")
export class ConnectController {
  constructor(@Inject(ConnectService) private readonly connect: ConnectService) {}
  @Get("connections") list(@Me() me: Account): Promise<Connections> {
    return this.connect.list(me);
  }
  @Delete("connections/:id") @HttpCode(204) remove(@Me() me: Account, @Param("id") id: string) {
    return this.connect.remove(me, id);
  }
  @Get("connect/:ask") ask(@Param("ask") ask: string): Promise<ConnectAsk> {
    return this.connect.ask(ask);
  }
  @Post("connect/:ask") answer(
    @Me() me: Account,
    @Param("ask") ask: string,
    @Body() body: unknown,
  ): Promise<ConnectGo> {
    return this.connect.answer(me, ask, body);
  }
}
