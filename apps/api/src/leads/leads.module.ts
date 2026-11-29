import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { z } from "zod";
import { CurrentCaller, ServiceAuthGuard, type Caller } from "../auth/service-auth.js";
import { DB } from "../database/database.module.js";
import { LeadsService } from "./leads.service.js";

const Paging = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** The signed-in professional's enquiries. Someone without a page gets 404, as if the list did not exist. */
@Controller("v1/me/leads")
@UseGuards(ServiceAuthGuard)
export class LeadsController {
  private readonly leads: LeadsService;
  constructor(@Inject(DB) db: Db) {
    this.leads = new LeadsService(db);
  }

  private async page(caller: Caller): Promise<string> {
    const slug = await this.leads.slugFor(caller.email);
    if (!slug) throw new NotFoundException();
    return slug;
  }

  @Get()
  async list(@CurrentCaller() caller: Caller, @Query() query: Record<string, unknown>) {
    const p = Paging.safeParse(query);
    const { page, pageSize } = p.success ? p.data : { page: 1, pageSize: 20 };
    return this.leads.list(await this.page(caller), page, pageSize);
  }

  @Get("unread")
  async unread(@CurrentCaller() caller: Caller) {
    return { count: await this.leads.unread(await this.page(caller)) };
  }

  @Post("read-all")
  @HttpCode(204)
  async readAll(@CurrentCaller() caller: Caller) {
    await this.leads.markAllRead(await this.page(caller));
  }

  @Post(":id/read")
  @HttpCode(204)
  async read(@CurrentCaller() caller: Caller, @Param("id") id: string) {
    if (!(await this.leads.markRead(await this.page(caller), id))) throw new NotFoundException();
  }
}

@Module({ controllers: [LeadsController] })
export class LeadsModule {}
