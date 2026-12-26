import { verifyRecallRequest } from "@dosinex/shared/recall-token";
import { after } from "next/server";
import { getUserRecord } from "@/lib/accounts";
import { getCredentials } from "@/lib/credentials";
import { sendEmail } from "@/lib/email";
import { env, publicSiteUrl } from "@/lib/env";
import { requestPasswordReset } from "@/lib/password-reset";
import { allowResetRequest } from "@/lib/ratelimit";
import { credentialKv, credentialStore } from "@/lib/store";

/**
 * "Forgot your password?" on Dosinex Recall. Only Recall's servers can ask, with a note signed for one person, and the
 * answer is the same whether or not that person has an account.
 */
export async function POST(request: Request): Promise<Response> {
  const { RECALL_URL, RECALL_SHARED_SECRET } = env();
  if (!RECALL_URL || !RECALL_SHARED_SECRET) return new Response(null, { status: 404 });
  const note = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const who = verifyRecallRequest(note, RECALL_SHARED_SECRET, new Date(), "recall-forgot");
  if (!who) return new Response(null, { status: 401 });
  after(() =>
    requestPasswordReset(who.email, {
      kv: credentialKv(),
      creds: credentialStore(),
      accountExists: async (email) => Boolean((await getCredentials(email)) ?? (await getUserRecord(email))),
      // Every request comes from Recall's own server, so its address says nothing. Recall limits visitors itself.
      allow: (id) => allowResetRequest(id, `recall:${id}`),
      send: sendEmail,
      origin: publicSiteUrl().origin,
      recall: RECALL_URL,
    }),
  );
  return new Response(null, { status: 202 });
}
