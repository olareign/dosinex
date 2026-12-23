import {
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Inject,
  Injectable,
  Module,
  NotFoundException,
  Param,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type { Db } from "@dosinex/shared";
import { verifyRecallRequest } from "@dosinex/shared/recall-token";
import type { Request } from "express";
import { CurrentCaller, type Caller } from "../auth/service-auth.js";
import { AppConfig } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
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

@Module({ controllers: [RecallController], providers: [RecallGuard] })
export class RecallModule {}
