import { Inject, Injectable, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import {
  KeepVideoInput,
  type KeepVideoStart,
  type OnlineVideo,
  type OnlineVideos,
  type OpenVideo,
  type VideoType,
} from "@dosinex/recall";
import type { Account } from "../auth/auth.js";
import { ENV, type Env } from "../config/config.js";
import { Database, iso, type Q, type Row } from "../database/database.js";
import { planNow } from "../passes/passes.service.js";
import { ApiProblem, notFound, read } from "../problem.js";
import { Providers } from "../providers.js";
import { need, readSettings } from "../settings.js";
import { tryStore, type VideoStore } from "./store.js";

const objectKey = (accountId: string, id: string) => `videos/${accountId}/${id}`;
const toVideo = (r: Row): OnlineVideo => ({
  id: r.id as string,
  key: r.request_key as string,
  title: r.title as string,
  seconds: Number(r.seconds),
  bytes: Number(r.bytes),
  type: r.type as VideoType,
  createdAt: iso(r.created_at),
});
const notNow = () =>
  new ApiProblem(403, "PAUSED", "Videos cannot be kept online right now. Yours is still on this device.");
const away = (err: unknown) => {
  console.error("[videos] storage:", err instanceof Error ? err.message.slice(0, 120) : "unknown");
  return new ApiProblem(502, "AWAY", "The video storage did not answer. Try again in a minute.");
};
const fileName = (title: string, type: VideoType) =>
  `${title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "video"}.${type === "video/mp4" ? "mp4" : "webm"}`;

/** Online copies of videos. Each is sent only when its owner asks, and only its owner can open it. */
@Injectable()
export class VideosService implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer: NodeJS.Timeout | undefined;
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Providers) private readonly providers: Providers,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onApplicationBootstrap() {
    const store = this.providers.videos({ isDemo: false });
    if (!store || this.env.NODE_ENV === "test") return;
    tryStore(store).then(
      () => console.log("[videos] storage is ready"),
      (err) => console.error("[videos] storage does not work:", err instanceof Error ? err.message : "unknown"),
    );
    this.timer = setInterval(() => this.tidySoon(), 600_000);
    this.timer.unref();
  }
  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  list(me: Account): Promise<OnlineVideos> {
    return this.db.as(me.id, async (q) => ({
      items: (
        await q.query(
          "select * from videos where account_id = $1 and state = 'kept' order by created_at desc, id limit 200",
          [me.id],
        )
      ).map(toVideo),
      most: (await readSettings(q)).settings.onlineVideos,
    }));
  }

  /** Gives the browser an address to send the file to. Asking again for the same video carries on with it. */
  async start(me: Account, body: unknown): Promise<KeepVideoStart> {
    const input = read(KeepVideoInput, body);
    const store = this.providers.videos(me);
    if (!store) throw notNow();
    const row = await this.db.as(me.id, async (q) => {
      // One at a time for each person, so two tabs cannot both take the last place.
      await q.query("select pg_advisory_xact_lock(hashtextextended('videos:' || $1, 0))", [me.id]);
      const [had] = await q.query("select * from videos where account_id = $1 and request_key = $2", [
        me.id,
        input.key,
      ]);
      if (had?.state === "kept") return had;
      await need(q, me, "online");
      if ((await planNow(q, me)).access === "free")
        throw new ApiProblem(403, "NEED_PASS", "Keeping videos online comes with a pass.");
      // Only the file first announced fits the record, so a changed one starts again.
      if (had && Number(had.bytes) === input.bytes && had.type === input.type) return had;
      if (had) await q.query("delete from videos where id = $1 and account_id = $2", [had.id, me.id]);
      const most = (await readSettings(q)).settings.onlineVideos;
      // One that is on its way holds a place for an hour, so giving up half way does not use it up for long.
      const [n] = await q.query<{ n: number }>(
        `select count(*)::int as n from videos
         where account_id = $1 and (state = 'kept' or created_at > now() - interval '1 hour')`,
        [me.id],
      );
      if (n!.n >= most)
        throw new ApiProblem(
          409,
          "FULL",
          `You can keep ${most} videos online at a time. Delete one you no longer need, then try again.`,
        );
      const [made] = await q.query(
        `insert into videos (account_id, request_key, title, seconds, bytes, type) values ($1, $2, $3, $4, $5, $6)
         returning *`,
        [me.id, input.key, input.title, input.seconds, input.bytes, input.type],
      );
      return made!;
    });
    const video = toVideo(row);
    if (row.state === "kept") return { video, upload: null };
    return { video, upload: await store.upload(objectKey(me.id, video.id), video.type, video.bytes) };
  }

  /** Looks in storage before saying a video is kept, so nobody deletes their own copy on the strength of a guess. */
  async arrived(me: Account, id: string): Promise<OnlineVideo> {
    const { row, store } = await this.find(me, id);
    if (row.state === "kept") return toVideo(row);
    const size = await store.size(objectKey(me.id, id)).catch((err) => Promise.reject(away(err)));
    if (size !== Number(row.bytes))
      throw new ApiProblem(409, "NOT_ARRIVED", "The video did not arrive in one piece. Try again.");
    const [kept] = await this.db.as(me.id, (q) =>
      q.query("update videos set state = 'kept' where id = $1 and account_id = $2 returning *", [id, me.id]),
    );
    if (!kept) throw notFound("That video");
    return toVideo(kept);
  }

  async open(me: Account, id: string): Promise<OpenVideo> {
    const { row, store } = await this.find(me, id);
    if (row.state !== "kept") throw notFound("That video");
    const v = toVideo(row);
    const key = objectKey(me.id, id);
    const [watch, download] = await Promise.all([
      store.open(key, v.type),
      store.open(key, v.type, fileName(v.title, v.type)),
    ]);
    return { watch, download };
  }

  async remove(me: Account, id: string): Promise<void> {
    await this.db.as(me.id, (q) => q.query("delete from videos where id = $1 and account_id = $2", [id, me.id]));
    this.tidySoon();
  }

  private async find(me: Account, id: string): Promise<{ row: Row; store: VideoStore }> {
    const [row] = await this.db.as(me.id, (q: Q) =>
      q.query("select * from videos where id = $1 and account_id = $2", [id, me.id]),
    );
    if (!row) throw notFound("That video");
    const store = this.providers.videos(me);
    if (!store) throw away(new Error("not connected"));
    return { row, store };
  }

  /** After the person's own work is done. A failure only leaves the file for the next round. */
  tidySoon(): void {
    void this.tidy().catch((err) => away(err));
  }
  /** Deletes files whose record is gone, and lets go of videos that never arrived. */
  async tidy(): Promise<number> {
    const store = this.providers.videos({ isDemo: false });
    if (!store) return 0;
    const due = await this.db.system(async (q) => {
      await q.query("delete from videos where state = 'sending' and created_at < now() - interval '1 day'");
      return q.query<{ object_key: string }>(
        "select object_key from video_trash where remove_after <= now() order by remove_after limit 100",
      );
    });
    for (const { object_key } of due) {
      await store.remove(object_key);
      await this.db.system((q) => q.query("delete from video_trash where object_key = $1", [object_key]));
    }
    return due.length;
  }
}
