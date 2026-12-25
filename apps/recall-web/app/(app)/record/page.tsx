import type { Item, OnlineVideos, Page } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { Recorder } from "@/components/recorder";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Record a video" };

export default async function RecordPage() {
  const me = await requirePerson();
  const open = me.features.recorder && me.plan.access !== "free";
  // Online copies stay reachable after a pass ends or keeping new ones is paused.
  const [online, stories] = await Promise.all([
    me.isDemo ? { items: [], most: 0 } : load<OnlineVideos>("/v1/videos"),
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
        canKeep={me.online && me.plan.access !== "free"}
        backdrops={me.features.backdrops}
        stories={stories.map((s) => ({ id: s.id, title: s.title, body: s.body }))}
      >
        {me.features.recorder ? (
          <>
            <h2>The recorder comes with a pass</h2>
            <p className="mut">Videos you saved before are still here.</p>
            <div className="btns">
              <Link className="btn primary" href="/plan">
                See passes
              </Link>
            </div>
          </>
        ) : (
          <>
            <h2>Recording is paused</h2>
            <p className="mut">It will open again soon. Videos you saved before are still here.</p>
          </>
        )}
      </Recorder>
    </>
  );
}
