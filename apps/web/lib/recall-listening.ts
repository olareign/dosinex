import type { ListeningTrouble } from "@dosinex/recall/admin";

/** Said the same way on the overview and on the Recall page. Only admins read it, so the service is named. */
export function listeningWords({ why, people }: ListeningTrouble): { title: string; note: string } {
  const who = people === 1 ? "1 person’s call" : `${people} people’s calls`;
  return why === "quota_exceeded"
    ? {
        title: "Recall’s online listening has run out of credit",
        note: `${who} went over to slower listening on their own computer. Add credit in ElevenLabs, under Subscription.`,
      }
    : {
        title: "Recall’s online listening is refused",
        note: `${who} went over to slower listening on their own computer. Check the ElevenLabs account and its key.`,
      };
}
