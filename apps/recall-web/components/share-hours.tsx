"use client";

import {
  type HoursFromSomeone,
  sayTime,
  ShareEmailInput,
  type SharedHours,
  type SharedPerson,
  ShareHoursInput,
  type ShareLink,
} from "@dosinex/recall";
import { Check, Copy, Minus, Plus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { changeHours, emailShare, shareHours, shareLink, stopSharing } from "@/lib/actions";
import "./share-hours.css";
import { useFeedback } from "./feedback";
import { Modal } from "./modal";
import { Ring } from "./ring";
import { Day, Field, Spinner, useJob } from "./ui";

type Owner = NonNullable<SharedHours["owner"]>;
const HOUR = 3600;
const YOU = "var(--p0)";
const colourOf = (p: SharedPerson) => `var(--p${(p.place % 4) + 1})`;
/** The same colour, paler: what is left. */
const pale = (colour: string) => `color-mix(in srgb, ${colour} 28%, var(--card))`;

/** Whole hours, one press at a time. */
function Hours({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <div className="hourstep" role="group" aria-label={label}>
      <button type="button" aria-label="One hour less" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <Minus size={18} aria-hidden />
      </button>
      <output aria-live="polite">{value} h</output>
      <button type="button" aria-label="One hour more" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}

/** One person's own link: copy it, or have it emailed. */
function Invite({ link, emails, onDone }: { link: ShareLink; emails: boolean; onDone: () => void }) {
  const { name } = link.person;
  const url = `${window.location.origin}/join/${link.token}`;
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const [email, setEmail] = useState("");
  const [said, setSaid] = useState<{ bad?: string; ok?: string }>({});
  const { busy, run } = useJob();
  const id = useId();
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const checked = ShareEmailInput.safeParse({ email });
    if (!checked.success) return setSaid({ bad: checked.error.issues[0]!.message });
    setSaid({});
    run(
      () => emailShare(link.person.id, email),
      () => setSaid({ ok: `Sent to ${checked.data.email}. Look in spam if it does not come.` }),
      (r) => setSaid({ bad: r.fields?.email ?? r.message }),
    );
  };
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={id}>{name}&apos;s own link</label>
        <input id={id} className="input" readOnly value={url} onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn primary"
          onClick={() =>
            void navigator.clipboard.writeText(url).then(
              () => setCopied("yes"),
              () => setCopied("no"),
            )
          }
        >
          {copied === "yes" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
          {copied === "yes" ? "Copied" : "Copy link"}
        </button>
        <p className="mut small" role="status">
          {copied === "yes"
            ? `Paste it to ${name} in any chat. It works once, for 48 hours.`
            : copied === "no"
              ? "That did not copy. Select the link above and copy it yourself."
              : "Works once, for one person, for 48 hours."}
        </p>
      </div>
      {emails && (
        <form className="sendmail" onSubmit={send} noValidate>
          <Field
            label="Or send it by email"
            name="email"
            type="email"
            autoComplete="off"
            placeholder="grace@example.com"
            max={254}
            value={email}
            onChange={(v) => {
              setEmail(v);
              setSaid({});
            }}
            error={said.bad}
          />
          <button className="btn" type="submit" disabled={busy || Boolean(said.ok)}>
            {busy && <Spinner />}
            {busy ? "Sending" : said.ok ? "Sent" : "Send"}
          </button>
          {said.ok && (
            <p className="mut small wrap" role="status">
              {said.ok}
            </p>
          )}
        </form>
      )}
      <button type="button" className="btn" onClick={onDone}>
        Done
      </button>
    </div>
  );
}

function NewShare({ view, onMade, onClose }: { view: Owner; onMade: (l: ShareLink) => void; onClose: () => void }) {
  const [key] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  // Taken when the box opened, so the number does not move while it is being chosen.
  const [{ most, left }] = useState({ most: view.canGive, left: view.leftSeconds });
  const [hours, setHours] = useState(Math.min(4, most));
  const [error, setError] = useState<{ name?: string; all?: string }>({});
  const { busy, run } = useJob();
  const check = () => {
    const r = ShareHoursInput.safeParse({ key, name, hours });
    return r.success ? undefined : r.error.issues.find((i) => i.path[0] === "name")?.message;
  };
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const wrong = check();
    setError({ name: wrong });
    if (wrong) return e.currentTarget.querySelector("input")?.focus();
    run(
      () => shareHours({ key, name, hours }),
      onMade,
      (r) => setError({ name: r.fields?.name, all: r.fields?.name ? undefined : r.message }),
    );
  };
  return (
    <form className="stack" onSubmit={submit} noValidate>
      {error.all && (
        <p className="note badn" role="alert">
          {error.all}
        </p>
      )}
      <Field
        label="Their name"
        name="name"
        placeholder="Grace"
        autoComplete="off"
        max={60}
        value={name}
        onChange={(v) => {
          setName(v);
          setError({});
        }}
        onLeave={() => name && setError({ name: check() })}
        error={error.name}
      />
      <div className="field">
        <span className="label">Hours to give</span>
        <Hours label="Hours to give" value={hours} min={1} max={most} onChange={setHours} />
        <p className="mut small">You keep {sayTime(left - hours * HOUR)}.</p>
      </div>
      <button className="btn primary" type="submit" disabled={busy}>
        {busy && <Spinner />}
        {busy ? "Making the link" : "Make the link"}
      </button>
      <button type="button" className="btn" onClick={onClose}>
        Cancel
      </button>
    </form>
  );
}

/** What the owner can do with one person: other hours, or none. */
function Change({ p, spare, onDone }: { p: SharedPerson; spare: number; onDone: () => void }) {
  const [hours, setHours] = useState(p.seconds / HOUR);
  const [sure, setSure] = useState(false);
  const [wrong, setWrong] = useState("");
  const { busy, run } = useJob();
  const { toast } = useFeedback();
  const back = p.seconds - p.usedSeconds;
  const fail = (r: { message: string }) => setWrong(r.message);
  const least = Math.max(1, Math.ceil(p.usedSeconds / HOUR));
  return (
    <div className="rehours">
      {p.state !== "expired" && !sure && (
        <>
          <Hours
            label={`Hours for ${p.name}`}
            value={hours}
            min={Math.min(least, p.seconds / HOUR)}
            max={Math.max(p.seconds / HOUR, Math.floor((p.seconds + spare) / HOUR))}
            onChange={(v) => {
              setHours(v);
              setWrong("");
            }}
          />
          <button
            type="button"
            className="btn primary"
            disabled={busy || hours * HOUR === p.seconds}
            onClick={() =>
              run(
                () => changeHours(p.id, hours),
                () => {
                  toast(`${p.name} now has ${hours} hour${hours === 1 ? "" : "s"}.`);
                  onDone();
                },
                fail,
              )
            }
          >
            {busy && <Spinner />}
            Save
          </button>
        </>
      )}
      {sure ? (
        <>
          <span className="small">
            {back > 0 && p.state !== "expired" ? `${sayTime(back)} come back to you.` : "Their link stops working."}
          </span>
          <button type="button" className="btn" onClick={() => setSure(false)}>
            Keep sharing
          </button>
          <button
            type="button"
            className="btn danger"
            disabled={busy}
            onClick={() =>
              run(
                () => stopSharing(p.id),
                () => toast(`You stopped sharing with ${p.name}.`),
                fail,
              )
            }
          >
            {busy && <Spinner />}
            Yes, stop sharing
          </button>
        </>
      ) : (
        <button type="button" className="linkish flush bad" onClick={() => setSure(true)}>
          {p.state === "expired" ? "Remove" : "Stop sharing"}
        </button>
      )}
      {wrong && (
        <p className="err" role="alert">
          {wrong}
        </p>
      )}
    </div>
  );
}

const now = (p: SharedPerson) =>
  p.state === "waiting"
    ? "Link not opened yet"
    : p.state === "expired"
      ? "The link ran out"
      : `${sayTime(p.usedSeconds)} used${p.busy ? ", on a call now" : ""}`;

/** My pass for someone with a 30-day pass: what is used, who has the rest, and sharing it. */
export function ShareOwner({ view, practices }: { view: Owner; practices: { left: number; of: number } }) {
  const [open, setOpen] = useState<string | null>(null);
  const [box, setBox] = useState<"new" | ShareLink | null>(null);
  const { busy, run } = useJob();
  const holding = view.people.filter((p) => p.state !== "expired");
  const used = view.ownSeconds + view.pastSeconds + view.people.reduce((n, p) => n + p.usedSeconds, 0);
  const free = view.places - holding.length;
  const kept = view.ownSeconds + view.leftSeconds;
  return (
    <section className="card stack" aria-label="Your pass">
      <div className="row sharehead">
        <div>
          <h2>30 days, {sayTime(view.seconds)} live</h2>
          <p className="mut">
            Ends <Day at={view.endsAt} />. {practices.left} of {practices.of} practices left.
          </p>
        </div>
        {view.canGive > 0 && (
          <button type="button" className="btn primary" onClick={() => setBox("new")}>
            <UserPlus size={18} aria-hidden />
            Share hours
          </button>
        )}
      </div>
      <div className="sharepass">
        <Ring
          className="big"
          total={Math.max(view.seconds, used)}
          arcs={[
            { value: view.ownSeconds, colour: YOU },
            { value: view.leftSeconds, colour: pale(YOU) },
            ...holding.flatMap((p) => [
              { value: p.usedSeconds, colour: colourOf(p) },
              { value: p.seconds - p.usedSeconds, colour: pale(colourOf(p)) },
            ]),
            { value: view.pastSeconds, colour: "var(--mut)" },
          ]}
        >
          <b>{sayTime(used)}</b>
          <span className="mut">used of {sayTime(view.seconds)}</span>
        </Ring>
        <ul aria-label="Who has the hours">
          <li className="sharer">
            <Ring
              total={Math.max(1, kept)}
              arcs={[
                { value: view.ownSeconds, colour: YOU },
                { value: view.leftSeconds, colour: pale(YOU) },
              ]}
            >
              Y
            </Ring>
            <div>
              <h3>You</h3>
              <p className="mut small">{sayTime(view.ownSeconds)} used</p>
            </div>
            <div className="remains">{sayTime(view.leftSeconds)} left</div>
          </li>
          {view.people.map((p) => (
            <li key={p.id} className="sharer" data-off={p.state === "expired" || undefined}>
              <Ring
                total={Math.max(1, p.seconds)}
                arcs={
                  p.state === "expired"
                    ? []
                    : [
                        { value: p.usedSeconds, colour: colourOf(p) },
                        { value: p.seconds - p.usedSeconds, colour: pale(colourOf(p)) },
                      ]
                }
              >
                {[...p.name][0]!.toUpperCase()}
              </Ring>
              <div>
                <h3 className="wrap">{p.name}</h3>
                <p className="mut small">{now(p)}</p>
              </div>
              <div className="remains">
                {p.state === "expired" ? "Hours are back" : `${sayTime(p.seconds - p.usedSeconds)} left`}
                <span>
                  {p.state !== "on" && (
                    <button
                      type="button"
                      className="linkish flush"
                      disabled={busy}
                      onClick={() => run(() => shareLink(p.id), setBox)}
                    >
                      {p.state === "expired" ? "New link" : "Get link"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="linkish flush"
                    aria-expanded={open === p.id}
                    aria-label={open === p.id ? `Close ${p.name}` : `Change ${p.name}`}
                    onClick={() => setOpen(open === p.id ? null : p.id)}
                  >
                    {open === p.id ? "Close" : "Change"}
                  </button>
                </span>
              </div>
              {open === p.id && <Change key={p.seconds} p={p} spare={view.leftSeconds} onDone={() => setOpen(null)} />}
            </li>
          ))}
        </ul>
      </div>
      <div className="row sharefoot">
        <p className="mut small">
          {holding.length} of {view.places} places used. You see hours, never anyone&apos;s calls.
          {view.pastSeconds > 0 && ` ${sayTime(view.pastSeconds)} used by people you no longer share with.`}
          {free > 0 &&
            view.canGive === 0 &&
            view.leftSeconds < HOUR &&
            " Less than an hour is left, so none can be shared."}
        </p>
        <Link className="btn" href="/live">
          Start a live call
        </Link>
      </div>
      {box && (
        <Modal title={box === "new" ? "Share your hours" : `Invite ${box.person.name}`} onClose={() => setBox(null)}>
          {box === "new" ? (
            <NewShare view={view} onMade={setBox} onClose={() => setBox(null)} />
          ) : (
            <Invite link={box} emails={view.emails} onDone={() => setBox(null)} />
          )}
        </Modal>
      )}
    </section>
  );
}

/** My pass for someone who was given hours. */
export function SharedPass({ from, selling }: { from: HoursFromSomeone; selling: boolean }) {
  const left = from.seconds - from.usedSeconds;
  return (
    <div className="heldby">
      <section className="card held" aria-label={`Hours shared by ${from.by}`}>
        <p className="mut">Shared by {from.by}</p>
        <Ring className="big" total={Math.max(1, from.seconds)} arcs={[{ value: from.usedSeconds, colour: YOU }]}>
          <b>{sayTime(left)}</b>
          <span className="mut">left of {sayTime(from.seconds)}</span>
        </Ring>
        <Link className="btn primary" href="/live">
          Start a live call
        </Link>
        <dl>
          <div>
            <dt>Used</dt>
            <dd>{sayTime(from.usedSeconds)}</dd>
          </div>
          <div>
            <dt>Ends</dt>
            <dd>
              <Day at={from.endsAt} />
            </dd>
          </div>
        </dl>
      </section>
      <section className="card stack" aria-labelledby={`went-${from.id}`}>
        <h2 id={`went-${from.id}`}>Where your time went</h2>
        {from.calls.length ? (
          <ul className="rows">
            {from.calls.map((c) => (
              <li key={c.id} className="row">
                <div>
                  <h3 className="wrap">{c.title}</h3>
                  <p className="mut small">
                    <Day at={c.at} />
                  </p>
                </div>
                <b>{sayTime(c.seconds)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mut">No calls yet. Your first one shows here, and only you see it.</p>
        )}
        <div className="askmore">
          <h3>Need more time?</h3>
          <p className="mut">
            Ask {from.by} for more hours{selling ? ", or add a pass of your own below" : ""}.
          </p>
        </div>
      </section>
    </div>
  );
}
