import { appRelease } from "@dosinex/recall/downloads";
import { frontDoor } from "@/lib/front-door";

/** The desktop app asks here for a newer version of itself. Nothing is offered while an admin has the app switched off. */
export async function GET(): Promise<Response> {
  const { desktop } = await frontDoor();
  return desktop ? Response.json(appRelease()) : new Response(null, { status: 404 });
}
