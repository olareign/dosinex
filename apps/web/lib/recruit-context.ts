import "server-only";
import { cache } from "react";
import { recruiterAccess } from "@/content/billing";
import { requireRecruiter } from "./session";

/** The signed-in recruiter and whether they can search right now, loaded once per request (layout + page). */
export const getRecruitContext = cache(async () => {
  const { email, recruiter } = await requireRecruiter();
  return { email, recruiter, access: recruiterAccess(recruiter) };
});
