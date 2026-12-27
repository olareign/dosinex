import { Inject, Injectable } from "@nestjs/common";
import {
  DEFAULT_RECALL_SETTINGS as SHIPPED,
  RECALL_FEATURE_LABEL,
  type RecallFeature,
  RecallSettings,
  type SavedSettings,
} from "@dosinex/recall/admin";
import type { Account } from "./auth/auth.js";
import { Database, type Q } from "./database/database.js";
import { ApiProblem } from "./problem.js";

/** The settings in force. Read every time, so a change applies to the next request on every server. */
export async function readSettings(q: Q): Promise<SavedSettings> {
  const [row] = await q.query<{ value: Partial<RecallSettings>; version: number }>(
    "select value, version from settings where id = 1",
  );
  if (!row) return { settings: SHIPPED, version: 0 };
  // A setting added after the last save starts on its shipped value.
  const settings = RecallSettings.parse({
    ...SHIPPED,
    ...row.value,
    limits: { ...SHIPPED.limits, ...row.value.limits },
    features: { ...SHIPPED.features, ...row.value.features },
  });
  return { settings, version: row.version };
}

const CLOSED: Record<
  Exclude<
    RecallFeature,
    | "recorder"
    | "backdrops"
    | "claude"
    | "speaking"
    | "desktop"
    | "hiddenCard"
    | "connect"
    | "demo"
    | "emails"
    | "install"
    | "welcome"
    | "passes"
    | "sharing"
    | "shareEmails"
  >,
  string
> = {
  screenshots: "Screenshots are paused for now. You can still type the question.",
  practice: "New practices are paused for now. Your old ones are still here to read.",
  live: "Live calls are paused for now. Your old remarks are still here to read.",
  cues: "New cue cards are paused for now. The ones you saved are still here.",
  online: "Keeping videos online is paused for now. Your video is still on this device.",
  callCvs: "Adding a CV for a call is paused for now. The ones you have are still here.",
  cvs: "Bringing CVs from Dosinex is paused for now. You can upload a CV file instead.",
};
/** Refuses politely when an admin has switched this off. The demo always shows the whole product. */
export async function need(q: Q, me: Pick<Account, "isDemo">, feature: keyof typeof CLOSED): Promise<void> {
  if (me.isDemo || (await readSettings(q)).settings.features[feature]) return;
  throw new ApiProblem(403, "PAUSED", CLOSED[feature]);
}

@Injectable()
export class SettingsService {
  constructor(@Inject(Database) private readonly db: Database) {}
  read(): Promise<SavedSettings> {
    return this.db.system(readSettings);
  }
  async on(feature: keyof typeof RECALL_FEATURE_LABEL): Promise<boolean> {
    return (await this.read()).settings.features[feature];
  }
  /** Saves only on top of the version the admin was looking at, so two admins never undo each other unseen. */
  async save(settings: RecallSettings, version: number): Promise<SavedSettings> {
    const [row] = await this.db.system((q) =>
      q.query<{ version: number }>(
        version === 0
          ? "insert into settings (id, value, version) values (1, $1::jsonb, 1 + $2) on conflict (id) do nothing returning version"
          : "update settings set value = $1::jsonb, version = version + 1, updated_at = now() where id = 1 and version = $2 returning version",
        [JSON.stringify(settings), version],
      ),
    );
    if (!row)
      throw new ApiProblem(
        409,
        "STALE",
        "Someone else saved while you were editing. Reload the page and make your change again.",
      );
    return { settings, version: row.version };
  }
}
