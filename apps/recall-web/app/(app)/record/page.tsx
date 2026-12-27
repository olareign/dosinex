import type { Item, OnlineVideos, Page, Plan } from "@dosinex/recall";
import type { Metadata } from "next";
import { Recorder } from "@/components/recorder";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Record a video" };

export default async function RecordPage() {
  const me = await requirePerson();
  const open = me.features.recorder;
  // Online copies stay reachable after a pass ends or keeping new ones is paused.
  const [online, plan, stories] = await Promise.all([
    load<OnlineVideos>("/v1/videos"),
    load<Plan>("/v1/plan"),
    open ? load<Page<Item>>("/v1/memory/items?state=kept&kind=story&pageSize=50").then((p) => p.items) : [],
  ]);
  return (
    <>
      <div className="head">
        <h1>Record a video</h1>
        <p className="mut">
          Your script sits by the camera and moves as you speak. The video stays on this device
          {me.online
            ? ", and you can keep a private copy online."
            : me.isDemo
              ? ". With your own account you can also keep a private copy online."
              : "."}
        </p>
      </div>
      <Recorder
        owner={me.id}
        demo={me.isDemo}
        open={open}
        online={online}
        can={
          // An API one release behind counts nothing.
          online.can ?? {
            minutes: 5,
            downloads: null,
            space: { usedBytes: online.items.reduce((n, v) => n + v.bytes, 0), ofBytes: 1e9 },
          }
        }
        passes={plan.passes}
        canKeep={me.online}
        backdrops={me.features.backdrops}
        stories={stories.map((s) => ({ id: s.id, title: s.title, body: s.body }))}
      >
        <h2>Recording is paused</h2>
        <p className="mut">It will open again soon. Videos you saved before are still here.</p>
      </Recorder>
    </>
  );
}
