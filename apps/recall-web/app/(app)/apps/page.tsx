import type { Metadata } from "next";
import { GetRecall } from "@/components/get-recall";
import { requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Get the apps" };

export default async function AppsPage() {
  const { features } = await requirePerson();
  return (
    <>
      <div className="head">
        <h1>Get the apps</h1>
        <p className="mut">Choose by where you take your interviews. They all open this account.</p>
      </div>
      <GetRecall {...features} />
    </>
  );
}
