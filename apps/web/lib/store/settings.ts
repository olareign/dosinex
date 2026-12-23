import "server-only";
import { readSettings, type Db, type PlatformSettings } from "@dosinex/shared";

export type SettingsActor = { id: string; name: string; email: string };

export function settingsStore(db: () => Db) {
  return {
    read: () => readSettings(db()),

    /**
     * Saves only over the version the admin was looking at, and writes history in the same statement. False means
     * someone else saved first.
     */
    async save(
      settings: PlatformSettings,
      version: number,
      actor: SettingsActor,
      detail: string,
      now: Date,
    ): Promise<boolean> {
      const rows = await db().query(
        `with created as (
           insert into platform_settings (id, value, version, updated_at)
           select 1, $1::jsonb, 1, $3::timestamptz where $2::int = 0
           on conflict (id) do nothing returning version
         ), updated as (
           update platform_settings set value = $1::jsonb, version = version + 1, updated_at = $3::timestamptz
           where id = 1 and version = $2::int returning version
         ), changed as (select version from created union all select version from updated),
         logged as (
           insert into admin_history (at, admin_id, admin_name, admin_email, action, detail, target)
           select $3::timestamptz, $4::uuid, $5, $6, 'plans', $7, '' from changed returning 1
         )
         select version from changed`,
        [JSON.stringify(settings), version, now.toISOString(), actor.id, actor.name, actor.email, detail],
      );
      return rows.length === 1;
    },

    /** How many accounts are on each plan today. Demo accounts are left out. */
    async counts(now: Date): Promise<{ free: number; pro: number; trial: number; paid: number }> {
      const [u] = await db().query<{ free: string; pro: string }>(
        `select count(*) filter (where not (plan = 'pro' or coalesce(pro_until > $1::timestamptz, false))) as free,
                count(*) filter (where plan = 'pro' or coalesce(pro_until > $1::timestamptz, false)) as pro
         from users where not is_demo`,
        [now.toISOString()],
      );
      const [r] = await db().query<{ trial: string; paid: string }>(
        `select count(*) filter (where trial_until > $1::timestamptz and not coalesce(paid_until > $1::timestamptz, false)) as trial,
                count(*) filter (where coalesce(paid_until > $1::timestamptz, false)) as paid
         from recruiters where not is_demo`,
        [now.toISOString()],
      );
      return { free: Number(u.free), pro: Number(u.pro), trial: Number(r.trial), paid: Number(r.paid) };
    },
  };
}
