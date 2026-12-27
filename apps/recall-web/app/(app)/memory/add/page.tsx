import { CAREER_PROMPT } from "@dosinex/recall";
import type { Metadata } from "next";
import { AddHistory } from "@/components/add-history";
import { requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Add history" };

export default async function AddPage() {
  const { features } = await requirePerson();
  return (
    <>
      <div className="head">
        <h1>Add your history</h1>
        <p className="mut">Paste it from an AI app that knows your work, or send your CV.</p>
      </div>
      <AddHistory prompt={CAREER_PROMPT} connect={features.connect} />
    </>
  );
}
