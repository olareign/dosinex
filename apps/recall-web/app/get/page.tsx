import { GetRecall } from "@/components/get-recall";
import { Frame } from "@/components/site/frame";
import { env } from "@/lib/env";
import { frontDoor } from "@/lib/front-door";
import { listed } from "@/lib/site";

export const metadata = listed(
  "/get",
  "Get the app for Mac, Windows and Chrome",
  "Download Dosinex Recall for a Mac or Windows computer, add it to Chrome or Edge, or keep it on your phone’s home screen.",
);

export default async function GetPage() {
  const door = await frontDoor();
  return (
    <Frame
      here="/get"
      dosinex={env().DOSINEX_URL}
      passes={door.passes}
      free={door.freePractices}
      invite={false}
      desktop={door.desktop}
      top={
        <div className="w hh">
          <h1>Get Recall where your calls are</h1>
          <p className="m">Choose by where you take your interviews. They all open the same account.</p>
        </div>
      }
    >
      <div className="w getpage">
        <GetRecall desktop={door.desktop} connect={door.connect} />
      </div>
    </Frame>
  );
}
