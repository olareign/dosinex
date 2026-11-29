import "server-only";
import type { RunRequest, RunResult } from "@dosinex/shared/code-run";
import { signTicket, type TicketPurpose } from "@dosinex/shared/tickets";
import { api, ApiError } from "./api";
import { env } from "./env";

/*
 * What assessments ask of the API (apps/api): running a person's code against tests, and tickets that let the
 * person's browser send a recording or snapshot straight to the API (recordings are too big for the web host). The
 * web app checks who is asking before it asks for a run or signs a ticket; the API checks the ticket again.
 */

/** Runs code on the API. `key` groups runs for the API's own limit (the invite id). */
export async function runCode(onBehalfOf: string, key: string, req: RunRequest): Promise<RunResult> {
  try {
    return await api<RunResult>(onBehalfOf, "v1/runner/run", { method: "POST", body: { ...req, key } });
  } catch (err) {
    if (err instanceof ApiError && err.status === 429)
      return {
        results: [],
        logs: [],
        error: "You have run the tests many times in a short while. Wait a minute and try again.",
      };
    if (err instanceof ApiError)
      return {
        results: [],
        logs: [],
        error: "The code runner is not answering right now. Your code is saved; try again in a moment.",
      };
    throw err;
  }
}

/** A short-lived ticket and the API address it is for. Null when the API is not configured. */
export function mediaTicket(
  purpose: TicketPurpose,
  id: string,
  scope: string,
  now = new Date(),
): { url: string; token: string } | null {
  const { API_URL, INTERNAL_API_SECRET } = env();
  if (!API_URL || !INTERNAL_API_SECRET) return null;
  const base = API_URL.endsWith("/") ? API_URL : `${API_URL}/`;
  const token = signTicket({ purpose, id, scope }, INTERNAL_API_SECRET, now, purpose === "media-get" ? 900 : 300);
  return { url: new URL(purpose === "media-put" ? "v1/media" : `v1/media/${id}`, base).toString(), token };
}
