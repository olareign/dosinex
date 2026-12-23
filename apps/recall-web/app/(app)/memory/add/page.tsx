import { CAREER_PROMPT } from "@dosinex/recall";
import type { Metadata } from "next";
import { AddHistory } from "@/components/add-history";

export const metadata: Metadata = { title: "Add history" };

export default function AddPage() {
  return (
    <>
      <div className="head">
        <h1>Tell Recall what you have really done</h1>
        <p className="mut">Your AI app already remembers a lot of it. Your CV has the rest.</p>
      </div>
      <AddHistory prompt={CAREER_PROMPT} />
    </>
  );
}
