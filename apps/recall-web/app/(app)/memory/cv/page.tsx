import type { DosinexCvs, SavedCv } from "@dosinex/recall";
import type { Metadata } from "next";
import Link from "next/link";
import { SavedCvs } from "@/components/cv-pick";
import { ChooseCvs, PageAddress } from "@/components/cvs";
import { env } from "@/lib/env";
import { load, requirePerson } from "@/lib/session";
import "@/components/call.css";

export const metadata: Metadata = { title: "Your CVs" };

export default async function CvPage() {
  const { features } = await requirePerson();
  const [saved, list] = await Promise.all([
    load<SavedCv[]>("/v1/cvs"),
    features.cvs ? load<DosinexCvs>("/v1/dosinex/cvs") : null,
  ]);
  return (
    <div className="stack wide">
      <SavedCvs cvs={saved} calls={features.live && !!features.callCvs} />
      {!list && <p className="mut">Bringing CVs from Dosinex is paused for now. You can still upload a file.</p>}
      {list && list.cvs.length > 0 && <ChooseCvs cvs={list.cvs} />}
      {list && !list.cvs.length && (
        <section className="stack" aria-labelledby="page">
          <div>
            <h2 id="page">Your CV page on Dosinex</h2>
            <p className="mut">
              {list.reachable
                ? "Give the address of a page you have, or make one free with the same account."
                : "Dosinex did not answer just now, so the CVs you made there cannot be listed."}
            </p>
          </div>
          {!list.reachable && (
            <div className="btns">
              <Link className="btn" href="/memory/cv">
                Try Dosinex again
              </Link>
            </div>
          )}
          <PageAddress />
          <p>
            <a href={env().DOSINEX_URL}>Make a page on Dosinex</a>
          </p>
        </section>
      )}
    </div>
  );
}
