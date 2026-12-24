import "server-only";
import type { AppInstalled, Device, InstallCount } from "@dosinex/recall/install";
import { countInstalls } from "@dosinex/recall/install";
import type { Db } from "@dosinex/shared";

/** Devices that opened Dosinex from its icon. A random id each, never a person. */
export function installStore(db: () => Db) {
  return {
    async add({ id, device }: AppInstalled): Promise<void> {
      await db().query("insert into app_installs (id, device) values ($1::uuid, $2) on conflict (id) do nothing", [
        id,
        device,
      ]);
    },
    async count(): Promise<InstallCount> {
      const rows = await db().query<{ device: Device; n: string; week: string }>(
        `select device, count(*) as n, count(*) filter (where created_at > now() - interval '7 days') as week
         from app_installs group by device`,
      );
      return countInstalls(rows.map((r) => ({ device: r.device, n: Number(r.n), week: Number(r.week) })));
    },
  };
}
