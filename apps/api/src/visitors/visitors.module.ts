import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Module,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { AdminRole, can, type Db, VisitorQuery, type VisitorAnswer } from "@dosinex/shared";
import { CurrentCaller, ServiceAuthGuard, type Caller } from "../auth/service-auth.js";
import { AppConfig, readGoogleKey } from "../config/app-config.js";
import { DB } from "../database/database.module.js";
import { GoogleError, makeGoogleAnalytics } from "./google-analytics.js";

/** Google allows a limited number of questions a day, and its own figures are not newer than this anyway. */
const KEEP_MS = 5 * 60_000;

/** Visitor figures for the admin dashboard. */
@Controller("v1/admin/visitors")
@UseGuards(ServiceAuthGuard)
export class VisitorsController {
  private readonly ask: ReturnType<typeof makeGoogleAnalytics> | null;
  private readonly kept = new Map<string, { until: number; answer: Promise<VisitorAnswer> }>();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(AppConfig) config: AppConfig,
  ) {
    const key = readGoogleKey(config.env.GOOGLE_ANALYTICS_KEY);
    this.ask = key ? makeGoogleAnalytics(key) : null;
  }

  @Get()
  async report(@CurrentCaller() caller: Caller, @Query() query: Record<string, unknown>): Promise<VisitorAnswer> {
    // The web app checks this too; the role is read again here, so a token for an ordinary person opens nothing.
    const [admin] = await this.db.query<{ role: string }>(
      "select role from admins where email = $1 and status = 'active'",
      [caller.email.toLowerCase()],
    );
    const role = AdminRole.safeParse(admin?.role);
    if (!role.success || !can(role.data, "stats.view")) throw new ForbiddenException();
    const q = VisitorQuery.safeParse(query);
    if (!q.success) throw new BadRequestException("Choose a site and a period from the list.");
    if (!this.ask) return { state: "not_set_up" };

    const name = `${q.data.site}:${q.data.days}`;
    const now = Date.now();
    const kept = this.kept.get(name);
    if (kept && kept.until > now) return kept.answer;
    const answer = this.fresh(this.ask, q.data);
    this.kept.set(name, { until: now + KEEP_MS, answer });
    // Only a good answer is kept.
    void answer.then(
      (a) => a.state !== "ok" && this.kept.delete(name),
      () => this.kept.delete(name),
    );
    return answer;
  }

  private async fresh(ask: ReturnType<typeof makeGoogleAnalytics>, q: VisitorQuery): Promise<VisitorAnswer> {
    try {
      return { state: "ok", report: await ask(q, new Date()) };
    } catch (err) {
      if (!(err instanceof GoogleError)) throw err;
      console.error(`[visitors] ${err.message}`);
      if (err.kind === "refused") return { state: "refused" };
      throw new ServiceUnavailableException("Google Analytics did not answer.");
    }
  }
}

@Module({ controllers: [VisitorsController] })
export class VisitorsModule {}
