import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Query } from "@nestjs/common";
import { type Account, Me } from "../auth/auth.js";
import { readId } from "../problem.js";
import { MemoryService } from "./memory.service.js";

@Controller("v1/memory")
export class MemoryController {
  constructor(@Inject(MemoryService) private readonly memory: MemoryService) {}

  @Get("items") items(@Me() me: Account, @Query() query: unknown) {
    return this.memory.items(me, query);
  }
  @Get("counts") counts(@Me() me: Account) {
    return this.memory.counts(me);
  }
  @Post("items") add(@Me() me: Account, @Body() body: unknown) {
    return this.memory.add(me, body);
  }
  @Post("items/keep") keep(@Me() me: Account, @Body() body: unknown) {
    return this.memory.keep(me, body);
  }
  @Get("items/:id") item(@Me() me: Account, @Param("id") id: string) {
    return this.memory.item(me, readId(id));
  }
  @Patch("items/:id") edit(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.memory.edit(me, readId(id), body);
  }
  @Post("items/:id/state") setState(@Me() me: Account, @Param("id") id: string, @Body() body: unknown) {
    return this.memory.setState(me, readId(id), body);
  }
  @Get("imports") imports(@Me() me: Account) {
    return this.memory.imports(me);
  }
  @Post("imports/paste") paste(@Me() me: Account, @Body() body: unknown) {
    return this.memory.paste(me, body);
  }
  @Post("imports/file") file(@Me() me: Account, @Body() body: unknown) {
    return this.memory.file(me, body);
  }
  @Post("imports/:id/retry") retry(@Me() me: Account, @Param("id") id: string) {
    return this.memory.retry(me, readId(id));
  }
  @Delete() @HttpCode(204) forget(@Me() me: Account) {
    return this.memory.forget(me);
  }
}

@Controller("v1/scripts")
export class ScriptsController {
  constructor(@Inject(MemoryService) private readonly memory: MemoryService) {}

  @Post("file") @HttpCode(200) file(@Body() body: unknown) {
    return this.memory.script(body);
  }
}
