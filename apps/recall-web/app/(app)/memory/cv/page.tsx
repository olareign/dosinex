import type { DosinexCvs, SavedCv } from "@dosinex/recall";
import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SavedCvs } from "@/components/cv-pick";
import { ChooseCvs, PageAddress, UploadCv } from "@/components/cvs";
import { env } from "@/lib/env";
import { load, requirePerson } from "@/lib/session";

export const metadata: Metadata = { title: "Your CVs" };

const Facts = ({ title, facts }: { title: string; facts: [string, string][] }) => (
  <section className="card stack">
    <h2>{title}</h2>
    {facts.map(([t, d]) => (
      <div key={t}>
        <h3>{t}</h3>
        <p className="mut">{d}</p>
      </div>
    ))}
  </section>
);

export default async function CvPage() {
  const { features } = await requirePerson();
  const saved = features.callCvs === undefined ? null : await load<SavedCv[]>("/v1/cvs");
  const uploaded = saved && <SavedCvs cvs={saved} calls={features.live && !!features.callCvs} />;
  if (!features.cvs)
    return (
      <>
        <div className="head">
          <h1>Bring your CV into Recall</h1>
          <p className="mut">Bringing CVs from Dosinex is paused for now. You can still upload a file.</p>
        </div>
        <div className="wide stack">
          {uploaded}
          <UploadCv />
        </div>
      </>
    );
  const list = await load<DosinexCvs>("/v1/dosinex/cvs");
  if (list.cvs.length)
    return (
      <>
        <div className="head">
          <h1>CVs</h1>
          <p className="mut">Keep one for each kind of job, and choose which one a call follows.</p>
        </div>
        <div className="two">
          <div className="stack">
            {uploaded}
            <UploadCv />
            <ChooseCvs cvs={list.cvs} />
          </div>
          <div className="stack">
            <Facts
              title="What Recall does with them"
              facts={[
                ["Counts each fact once", "The same job in two versions stays one item."],
                ["Fills in the job", "A practice can start with the job a version was made for."],
                ["Asks you to check", "What it adds to your memory waits until you keep it."],
              ]}
            />
            <Facts
              title="What you share"
              facts={[
                ["Only what you tick", "Recall does not read the versions you leave out."],
                ["Your page does not change", "Your answers and stories are never sent back to it."],
                ["Stop any time", "Turn sharing off in Account."],
              ]}
            />
          </div>
        </div>
      </>
    );
  return (
    <>
      <div className="head">
        <h1>Bring your CV into Recall</h1>
        <p className="mut">
          {list.reachable
            ? "There is no Dosinex CV on this account. You have three ways to add yours."
            : "Dosinex did not answer just now, so your saved CVs cannot be listed. You can still use one of these."}
        </p>
      </div>
      <div className="two">
        <div className="stack">
          {!list.reachable && (
            <Link className="btn" href="/memory/cv">
              Try Dosinex again
            </Link>
          )}
          {uploaded}
          <UploadCv />
          <PageAddress />
        </div>
        <section className="promo">
          <h2 style={{ fontSize: 22 }}>No CV page yet?</h2>
          <p>Make one free with Dosinex. Upload your CV, get your own page, and save a version for each job.</p>
          <ul className="stack tight">
            {["Same account as Recall", "3 saved versions free, 10 with Pro", "Share any of them with Recall"].map(
              (t) => (
                <li key={t} style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <Check size={17} aria-hidden /> {t}
                </li>
              ),
            )}
          </ul>
          <a className="btn" href={env().DOSINEX_URL}>
            Make my page on Dosinex
          </a>
        </section>
      </div>
    </>
  );
}
