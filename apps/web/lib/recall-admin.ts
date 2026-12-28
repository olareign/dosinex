import "server-only";
import type { Page, Problem, RecallShare, SettleState } from "@dosinex/recall";
import type {
  GivePassInput,
  AccessTo,
  EmailState,
  PassSold,
  Range,
  RecallCounts,
  RecallEmail,
  RecallIncome,
  RecallPayment,
  RecallPerson,
  RecallPersonDetail,
  RecallSettings,
  RecallSummary,
  SavedSettings,
  TriedAnswer,
  TryAnswerInput,
} from "@dosinex/recall/admin";
import { signToken } from "@dosinex/recall/tokens";
import { env } from "./env";

/*
 * Recall's API as the admin dashboard sees it. Recall trusts Dosinex to have checked the admin's role, so every page
 * and action calls `requireAdmin` first; this file only signs the question and carries it.
 */

export class RecallProblem extends Error {
  constructor(
    readonly kind: "not_set_up" | "away" | "refused",
    message: string,
    readonly status = 0,
  ) {
    super(message);
    this.name = "RecallProblem";
  }
}

/** Long enough for a sleeping server to wake up. */
const WAIT_MS = 45_000;

async function ask<T>(admin: { email: string }, method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  const { RECALL_API_URL, RECALL_SHARED_SECRET } = env();
  if (!RECALL_API_URL || !RECALL_SHARED_SECRET)
    throw new RecallProblem("not_set_up", "Recall is not connected to this dashboard yet.");
  let res: Response;
  try {
    res = await fetch(new URL(`/v1/admin/${path}`, RECALL_API_URL), {
      method,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(WAIT_MS),
      headers: {
        Authorization: `Bearer ${signToken({ aud: "dosinex-admin", sub: admin.email, secret: RECALL_SHARED_SECRET })}`,
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new RecallProblem("away", "Recall did not answer. It may be starting up. Try again in a minute.");
  }
  if (res.ok) return (await res.json()) as T;
  // 401 means the two servers hold different secrets, which nobody can fix by trying again.
  if (res.status === 401)
    throw new RecallProblem("not_set_up", "Recall does not recognise this dashboard. Check the secret they share.");
  if (res.status >= 500) throw new RecallProblem("away", "Recall had a problem. Try again in a minute.");
  const problem = (await res.json().catch(() => null)) as Problem | null;
  throw new RecallProblem("refused", problem?.message ?? "Recall could not do that.", res.status);
}

const query = (q: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (v === undefined || v === "" ? [] : [[k, String(v)]])));

export const recallAdmin = (admin: { email: string }) => ({
  summary: (days: Range) => ask<RecallSummary>(admin, "GET", `summary?${query({ days })}`),
  people: (q: { search?: string; status?: string; pass?: string; page: number; pageSize: number }) =>
    ask<Page<RecallPerson>>(admin, "GET", `people?${query(q)}`),
  person: (id: string) => ask<RecallPersonDetail>(admin, "GET", `people/${encodeURIComponent(id)}`),
  invite: (email: string) => ask<RecallPersonDetail>(admin, "POST", "people", { email }),
  access: (id: string, to: AccessTo) =>
    ask<RecallPersonDetail>(admin, "POST", `people/${encodeURIComponent(id)}/access`, { to }),
  signOut: (id: string) => ask<{ ended: number }>(admin, "POST", `people/${encodeURIComponent(id)}/sign-out`, {}),
  refill: (id: string) => ask<RecallPersonDetail>(admin, "POST", `people/${encodeURIComponent(id)}/refill`, {}),
  clearVideos: (id: string) =>
    ask<RecallPersonDetail>(admin, "POST", `people/${encodeURIComponent(id)}/videos/clear`, {}),
  givePass: (id: string, input: GivePassInput) =>
    ask<RecallPersonDetail>(admin, "POST", `people/${encodeURIComponent(id)}/passes`, input),
  endPass: (id: string, pass: string) =>
    ask<RecallPersonDetail>(
      admin,
      "POST",
      `people/${encodeURIComponent(id)}/passes/${encodeURIComponent(pass)}/end`,
      {},
    ),
  income: (days: Range) => ask<RecallIncome>(admin, "GET", `income?${query({ days })}`),
  payments: (q: { search?: string; status?: string; days?: number; page: number; pageSize: number }) =>
    ask<Page<RecallPayment>>(admin, "GET", `payments?${query(q)}`),
  checkPayment: (reference: string) => ask<SettleState>(admin, "POST", "payments/check", { reference }),
  counts: () => ask<RecallCounts>(admin, "GET", "counts"),
  emails: (q: { search?: string; state?: string; kind?: string; page: number; pageSize: number }) =>
    ask<Page<RecallEmail>>(admin, "GET", `emails?${query(q)}`),
  shares: (q: { search?: string; state?: string; sort?: string; page: number; pageSize: number }) =>
    ask<Page<RecallShare>>(admin, "GET", `shares?${query(q)}`),
  stopShare: (id: string) =>
    ask<{ owner: string; guest: string }>(admin, "POST", `shares/${encodeURIComponent(id)}/stop`, {}),
  sendAgain: (id: string) => ask<{ state: EmailState }>(admin, "POST", `emails/${encodeURIComponent(id)}/again`, {}),
  sendDue: () => ask<{ sent: number }>(admin, "POST", "emails/send-due", {}),
  untold: () => ask<PassSold[]>(admin, "POST", "payments/untold", {}),
  tryAnswer: (input: TryAnswerInput) => ask<TriedAnswer>(admin, "POST", "answers/try", input),
  settings: () => ask<SavedSettings>(admin, "GET", "settings"),
  saveSettings: (settings: RecallSettings, version: number) =>
    ask<SavedSettings>(admin, "PUT", "settings", { settings, version }),
});

/** For pages: the answer, or why there is none, so a page can say so instead of breaking. */
export async function fromRecall<T>(job: Promise<T>): Promise<{ data: T } | { problem: RecallProblem }> {
  try {
    return { data: await job };
  } catch (err) {
    if (err instanceof RecallProblem) return { problem: err };
    throw err;
  }
}
