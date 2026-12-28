import { unstable_rethrow } from "next/navigation";

/**
 * How an admin action ended. `here`: nothing was sent, because something on the form itself has to be put right first.
 * That is said beside the field, not in the pop-up.
 */
export type Outcome = { ok: boolean; message?: string; error?: string; link?: string; here?: boolean };

/** What the pop-up says about it. */
export const inWords = (r: Outcome) =>
  r.ok
    ? { title: "Done", text: r.message || "Your change is saved." }
    : { title: "That didn't work", text: r.error || "Nothing was changed. Try again." };

/** Runs an action and always comes back with an answer, also when the server cannot be reached. */
export async function attempt(job: () => Promise<Outcome>): Promise<Outcome> {
  try {
    return await job();
  } catch (err) {
    // Being sent to the sign-in page is not a failure.
    unstable_rethrow(err);
    console.error("[admin] an action did not finish:", err instanceof Error ? err.name : "unknown");
    return {
      ok: false,
      error: "The server did not answer, so this may or may not have been saved. Refresh the page to check first.",
    };
  }
}
