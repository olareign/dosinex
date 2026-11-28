"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { moveStageAction, removeFromRoleAction } from "@/app/(recruit)/recruit/hiring-actions";
import { Avatar } from "@/components/recruit/Avatar";
import { Toast } from "@/components/recruit/AddToRoleMenu";
import { ConfirmDialog } from "@/components/cms/ConfirmDialog";
import { BOARD_STAGES, STAGES, STAGE_LABEL, type Stage } from "@/content/assessments";

export type Card = {
  slug: string;
  name: string;
  headline: string;
  available: boolean;
  next: string;
  attention: boolean;
  fit: string;
  when: string;
  stage: Stage;
};

/**
 * The pipeline: five stage columns, a Move menu on every card, and dragging for those who like it. Hired and Not a fit
 * leave the board and stay in the List tab. The move happens at once on screen and is put back if the save fails.
 */
export function Board({ roleId, cards: initial }: { roleId: string; cards: Card[] }) {
  // The page gives this a new key whenever the saved data changes, so the first value is always current.
  const [cards, setCards] = useState(initial);
  const [menu, setMenu] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [removing, setRemoving] = useState<{ slug: string; name: string } | null>(null);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const onDoc = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".bd-menu, .bd-mv")) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  const move = (slug: string, to: Stage) => {
    const card = cards.find((c) => c.slug === slug);
    setMenu(null);
    if (!card || card.stage === to) return;
    const from = card.stage;
    setCards((cs) =>
      cs.map((c) => (c.slug === slug ? { ...c, stage: to, next: "Moved just now", attention: false } : c)),
    );
    start(async () => {
      const r = await moveStageAction(roleId, slug, to);
      if (!r.ok) {
        setCards((cs) => cs.map((c) => (c.slug === slug ? { ...c, stage: from } : c)));
        setToast({ text: r.error, error: true });
      } else setToast({ text: `${card.name} moved to ${STAGE_LABEL[to]}`, error: false });
    });
  };
  const remove = (slug: string, name: string) => {
    setMenu(null);
    setRemoving(null);
    start(async () => {
      const r = await removeFromRoleAction(roleId, slug);
      if (r.ok) setCards((cs) => cs.filter((c) => c.slug !== slug));
      setToast({ text: r.ok ? `${name} removed from this role.` : r.error, error: !r.ok });
    });
  };

  return (
    <div ref={box}>
      <div className="hr-board" role="list" aria-label="Pipeline stages">
        {BOARD_STAGES.map((stage) => {
          const here = cards.filter((c) => c.stage === stage);
          return (
            <section
              key={stage}
              role="listitem"
              aria-label={`${STAGE_LABEL[stage]}, ${here.length} ${here.length === 1 ? "person" : "people"}`}
              className={over === stage ? "bd-over" : undefined}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(stage);
              }}
              onDragLeave={() => setOver((o) => (o === stage ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const slug = e.dataTransfer.getData("text/plain");
                if (slug) move(slug, stage);
              }}
            >
              <div className="hr-col-h">
                <span className={`hr-st hr-st--${stage}`}>{STAGE_LABEL[stage]}</span>
                <b>{here.length}</b>
              </div>
              <div className="hr-cards">
                {here.map((c) => (
                  <article
                    key={c.slug}
                    className="hr-pc"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", c.slug)}
                  >
                    <div className="hr-who">
                      <Avatar name={c.name} />
                      <div style={{ minWidth: 0 }}>
                        {c.available ? <Link href={`/recruit/find?p=${c.slug}`}>{c.name}</Link> : <b>{c.name}</b>}
                        <small>{c.headline}</small>
                      </div>
                    </div>
                    <div className={`bd-next${c.attention ? " att" : ""}`}>{c.next}</div>
                    <div className="bd-ft">
                      {c.fit && <span>{c.fit}</span>}
                      <span>{c.when}</span>
                      <button
                        type="button"
                        className="bd-mv"
                        aria-haspopup="menu"
                        aria-expanded={menu === c.slug}
                        aria-label={`Move ${c.name}`}
                        onClick={() => setMenu(menu === c.slug ? null : c.slug)}
                      >
                        Move <ChevronDown size={13} aria-hidden="true" />
                      </button>
                    </div>
                    {menu === c.slug && (
                      <div className="bd-menu" role="menu" aria-label={`Move ${c.name} to`}>
                        <h3>Move {c.name.split(" ")[0]} to</h3>
                        {STAGES.map((s) => (
                          <button
                            key={s}
                            type="button"
                            role="menuitem"
                            className={`bd-opt${s === c.stage ? " on" : ""}${s === "not_a_fit" ? " bad" : ""}`}
                            onClick={() => move(c.slug, s)}
                          >
                            {STAGE_LABEL[s]}
                            {s === c.stage && <small>now</small>}
                          </button>
                        ))}
                        <button
                          type="button"
                          role="menuitem"
                          className="bd-opt bad"
                          onClick={() => {
                            setMenu(null);
                            setRemoving({ slug: c.slug, name: c.name });
                          }}
                        >
                          Remove from role
                        </button>
                        <small>Or drag the card. Only you move people; Dosinex never does.</small>
                      </div>
                    )}
                  </article>
                ))}
                {here.length === 0 && (
                  <div className="hr-empty-col">
                    {stage === "offer"
                      ? "Nobody here yet. Move someone here when you make an offer."
                      : "Nobody here yet."}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? ""} from this role?`}
        body="They leave the pipeline. Their stage history and any assessment answers are kept."
        confirmLabel="Remove"
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove(removing.slug, removing.name)}
      />
      {toast && <Toast text={toast.text} error={toast.error} onClose={() => setToast(null)} />}
    </div>
  );
}
