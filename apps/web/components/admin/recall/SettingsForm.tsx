"use client";

import { passDays, passTier } from "@dosinex/recall";
import {
  describeRecallChanges,
  featureWorks,
  LIMIT_KEYS,
  LIMIT_LABEL,
  type LimitKey,
  RECALL_FEATURE_GROUPS,
  RECALL_FEATURE_LABEL,
  RECALL_FEATURES,
  type RecallFeature,
  RecallSettings,
} from "@dosinex/recall/admin";
import {
  GraduationCap,
  Banknote,
  Camera,
  Cloud,
  EyeOff,
  FileText,
  FileUser,
  Footprints,
  Image as Picture,
  Link2,
  type LucideIcon,
  Mail,
  MailPlus,
  Mic,
  MonitorDown,
  PlayCircle,
  Radio,
  Search,
  Share2,
  Smartphone,
  Sparkles,
  StickyNote,
  Video,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { saveRecallSettingsAction } from "@/app/(platform)/admin/recall-actions";
import { AdminDialog } from "@/components/admin/Dialog";
import { Button } from "@/components/sp/Button";

/** Numbers stay as typed, so a half-typed one is never rewritten under the person's cursor. */
type Draft = { text: Record<string, string>; features: RecallSettings["features"]; onSale: boolean[] };

const VIDEO = ["videoMinutes", "videoDownloads", "videoSpaceMb"] as const;
const videoText = (at: string, v: RecallSettings["freeVideo"]) => VIDEO.map((k) => [`${at}.${k}`, String(v[k])]);
const videoFrom = (at: string, text: Draft["text"]) =>
  Object.fromEntries(VIDEO.map((k) => [k, toNumber(text[`${at}.${k}`])]));

export const toDraft = (s: RecallSettings): Draft => ({
  features: { ...s.features },
  onSale: s.passes.map((p) => p.onSale),
  text: {
    ...Object.fromEntries(
      s.passes.flatMap((p, i) => [
        [`passes.${i}.usdCents`, String(p.usdCents / 100)],
        [`passes.${i}.ngnKobo`, String(p.ngnKobo / 100)],
        [`passes.${i}.liveHours`, String(p.liveHours)],
        [`passes.${i}.practices`, String(p.practices)],
        [`passes.${i}.freeScreenshots`, String(p.freeScreenshots)],
        ...videoText(`passes.${i}`, p),
      ]),
    ),
    ...Object.fromEntries(LIMIT_KEYS.map((k) => [`limits.${k}`, String(s.limits[k])])),
    nairaPerDollar: String(s.nairaPerDollar),
    onlineVideos: String(s.onlineVideos),
    freePractices: String(s.freePractices),
    screenshotMinutes: String(s.screenshotMinutes),
    ...Object.fromEntries(videoText("freeVideo", s.freeVideo)),
    monthlyCapCents: String(s.monthlyCapCents / 100),
  },
});
/** "23,000" and "4.50" are fine; anything else is a mistake to point out. */
const toNumber = (t = "") => {
  const plain = t.replaceAll(",", "").trim();
  return /^\d+(\.\d{1,2})?$/.test(plain) ? Number(plain) : Number.NaN;
};
const small = (t?: string) => Math.round(toNumber(t) * 100);
export const fromDraft = (saved: RecallSettings, d: Draft) =>
  RecallSettings.safeParse({
    features: d.features,
    passes: saved.passes.map((p, i) => ({
      days: p.days,
      usdCents: small(d.text[`passes.${i}.usdCents`]),
      ngnKobo: small(d.text[`passes.${i}.ngnKobo`]),
      liveHours: toNumber(d.text[`passes.${i}.liveHours`]),
      practices: toNumber(d.text[`passes.${i}.practices`]),
      freeScreenshots: toNumber(d.text[`passes.${i}.freeScreenshots`]),
      ...videoFrom(`passes.${i}`, d.text),
      onSale: d.onSale[i],
    })),
    limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, toNumber(d.text[`limits.${k}`])])),
    nairaPerDollar: toNumber(d.text.nairaPerDollar),
    onlineVideos: toNumber(d.text.onlineVideos),
    freePractices: toNumber(d.text.freePractices),
    screenshotMinutes: toNumber(d.text.screenshotMinutes),
    freeVideo: videoFrom("freeVideo", d.text),
    monthlyCapCents: small(d.text.monthlyCapCents),
    // Chosen on a page of its own. Saving here must not put it back.
    answers: saved.answers,
    speeds: saved.speeds,
    fields: saved.fields,
  });

const ICON: Record<RecallFeature, LucideIcon> = {
  live: Radio,
  screenshots: Camera,
  desktop: MonitorDown,
  hiddenCard: EyeOff,
  practice: GraduationCap,
  speaking: Mic,
  recorder: Video,
  backdrops: Picture,
  online: Cloud,
  cues: StickyNote,
  cvs: FileText,
  claude: Sparkles,
  connect: Link2,
  demo: PlayCircle,
  install: Smartphone,
  welcome: Footprints,
  callCvs: FileUser,
  emails: Mail,
  passes: Banknote,
  sharing: Share2,
  shareEmails: MailPlus,
};
const LIMIT_ABOUT: Record<LimitKey, string> = {
  sort: "Times pasted history can be sorted into memory.",
  practice: "Mock interviews that can be started.",
  answer: "Practice answers that get feedback.",
  cue: "Cue cards that can be made from a story.",
  call: "Live calls that can be started.",
};
/** Said beside a number when the row of headings has no room. */
const SHORT: Record<string, string> = {
  usdCents: "Dollars",
  ngnKobo: "Naira",
  liveHours: "Live hours",
  practices: "Practices",
  freeScreenshots: "Free screenshots",
  videoMinutes: "Minutes",
  videoDownloads: "Downloads",
  videoSpaceMb: "Space, MB",
};
const TABS = [
  { id: "features", label: "Features" },
  { id: "passes", label: "Passes and prices" },
  { id: "limits", label: "Limits" },
] as const;
type Tab = (typeof TABS)[number]["id"];
/** Where a mistake is, so the tab that holds it can say so. */
const tabOf = (path: string): Tab =>
  /^(passes|nairaPerDollar|freePractices|screenshotMinutes|freeVideo)/.test(path) ? "passes" : "limits";
const SHOW = ["all", "on", "off"] as const;

export function RecallSettingsForm({ saved, version }: { saved: RecallSettings; version: number }) {
  const [draft, setDraft] = useState(() => toDraft(saved));
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("features");
  const [find, setFind] = useState("");
  const [show, setShow] = useState<(typeof SHOW)[number]>("all");
  const tabs = useRef<HTMLDivElement>(null);
  const parsed = fromDraft(saved, draft);
  const problems = new Map(parsed.success ? [] : parsed.error.issues.map((i) => [i.path.join("."), i.message]));
  const changes = parsed.success ? describeRecallChanges(saved, parsed.data) : [];
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  const wrong = new Set([...problems.keys()].map(tabOf));

  // Usage & cost links straight to one of the limits.
  useEffect(() => {
    const follow = () => {
      const id = location.hash.slice(1);
      if (id !== "videos" && id !== "cap") return;
      setTab("limits");
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "center" }));
    };
    follow();
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  const byKey = (e: KeyboardEvent) => {
    const at = TABS.findIndex((t) => t.id === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = TABS[(to + TABS.length) % TABS.length]!;
    setTab(next.id);
    tabs.current?.querySelector<HTMLElement>(`#tab-${next.id}`)?.focus();
  };

  const field = (path: string, label: string, sign?: "$" | "₦", hidden?: boolean) => (
    <div className="sp-field" key={path} data-short={SHORT[path.split(".").at(-1)!]}>
      <label htmlFor={path} className={hidden ? "sp-visually-hidden" : undefined}>
        {label}
      </label>
      <span className={sign && "adr-money"}>
        {sign && <span aria-hidden="true">{sign}</span>}
        <input
          id={path}
          className="sp-input"
          inputMode={sign === "$" ? "decimal" : "numeric"}
          placeholder={sign ? "Amount" : "Number"}
          maxLength={12}
          value={draft.text[path]}
          onChange={(e) => setDraft((d) => ({ ...d, text: { ...d.text, [path]: e.target.value } }))}
          aria-invalid={problems.has(path) || undefined}
          aria-describedby={problems.has(path) ? `${path}-problem` : undefined}
        />
      </span>
      {problems.has(path) && (
        <p className="ad-problem" id={`${path}-problem`}>
          {problems.get(path)}
        </p>
      )}
    </div>
  );

  const limit = (path: string, label: string, about: string, sign?: "$" | "₦", id?: string) => (
    <div className="adr-line" key={path} id={id}>
      <span>
        <b>{label}</b>
        <small>{about}</small>
      </span>
      {field(path, label, sign, true)}
    </div>
  );
  const flip = (name: RecallFeature, describedBy?: string) => (
    <input
      type="checkbox"
      role="switch"
      className="ad-switch"
      aria-label={RECALL_FEATURE_LABEL[name].label}
      aria-describedby={describedBy}
      checked={draft.features[name]}
      disabled={blocked(name)}
      onChange={(e) => setDraft((d) => ({ ...d, features: { ...d.features, [name]: e.target.checked } }))}
    />
  );
  const blocked = (name: RecallFeature) => {
    const { needs } = RECALL_FEATURE_LABEL[name];
    return !!needs && !featureWorks(draft.features, needs);
  };
  const card = (name: RecallFeature) => {
    const { label, on, off, needs } = RECALL_FEATURE_LABEL[name];
    const Icon = ICON[name];
    return (
      <li key={name}>
        <label className="adr-feature" data-off={!featureWorks(draft.features, name) || undefined}>
          <Icon aria-hidden />
          <span>
            <b>{label}</b>
            <small id={`about-${name}`} data-needs={blocked(name) || undefined}>
              {blocked(name)
                ? `Needs ${RECALL_FEATURE_LABEL[needs!].label} to be on.`
                : draft.features[name]
                  ? `${on}.`
                  : `Off. ${off}.`}
            </small>
          </span>
          {flip(name, `about-${name}`)}
        </label>
      </li>
    );
  };

  const working = RECALL_FEATURES.filter((name) => featureWorks(draft.features, name)).length;
  const counts = { all: RECALL_FEATURES.length, on: working, off: RECALL_FEATURES.length - working };
  const wanted = find.trim().toLowerCase();
  const groups = RECALL_FEATURE_GROUPS.map((g) => ({
    ...g,
    on: g.features.filter((name) => featureWorks(draft.features, name)).length,
    seen: g.features.filter(
      (name) =>
        (show === "all" || featureWorks(draft.features, name) === (show === "on")) &&
        `${RECALL_FEATURE_LABEL[name].label} ${RECALL_FEATURE_LABEL[name].on} ${g.title}`
          .toLowerCase()
          .includes(wanted),
    ),
  })).filter((g) => g.seen.length);
  const panel = (id: Tab) => ({
    id: `panel-${id}`,
    role: "tabpanel",
    "aria-labelledby": `tab-${id}`,
    hidden: tab !== id,
    className: "adr-panel",
  });

  return (
    <>
      <form
        className="ad-plans adr-settings"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (changes.length) setOpen(true);
        }}
      >
        <div className="adr-tabs" role="tablist" aria-label="Plans and features" ref={tabs} onKeyDown={byKey}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-controls={`panel-${t.id}`}
              aria-selected={tab === t.id}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {wrong.has(t.id) && <span className="ad-chip ad-chip--red">Fix</span>}
            </button>
          ))}
        </div>

        <section {...panel("features")}>
          <div className="adr-tools">
            <span className="adr-find">
              <Search aria-hidden />
              <input
                type="search"
                className="sp-input"
                aria-label="Find a feature"
                placeholder="Find a feature"
                maxLength={60}
                value={find}
                onChange={(e) => setFind(e.target.value)}
                // Return here would otherwise ask to save.
                onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              />
            </span>
            <div className="adr-show" role="group" aria-label="Show">
              {SHOW.map((s) => (
                <button key={s} type="button" aria-pressed={show === s} onClick={() => setShow(s)}>
                  {{ all: "All", on: "On", off: "Off" }[s]} {counts[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="adr-groups">
            {groups.map((g) => (
              <section key={g.title} className="adr-group">
                <div>
                  <h2>{g.title}</h2>
                  <p>{g.about}</p>
                  <span>
                    {g.on} of {g.features.length} on
                  </span>
                </div>
                <ul>{g.seen.map(card)}</ul>
              </section>
            ))}
            {!groups.length && (
              <div className="adr-nothing" role="status">
                <p>No feature matches that.</p>
                <Button
                  onClick={() => {
                    setFind("");
                    setShow("all");
                  }}
                >
                  Show all features
                </Button>
              </div>
            )}
          </div>
        </section>

        <section {...panel("passes")}>
          <div className="ad-card">
            <label className="adr-line">
              <span>
                <b>Selling passes</b>
                <small id="about-selling">
                  {draft.features.passes
                    ? "Real calls need a pass, and people can buy one."
                    : "Nothing is on sale. Everyone can use Recall for free."}
                </small>
              </span>
              {flip("passes", "about-selling")}
            </label>
          </div>
          <div className="ad-card">
            <div>
              <h2>Passes</h2>
              <p className="ad-note">
                A change applies to the next person who buys. Anyone who has a pass keeps what they paid for.
              </p>
              {problems.has("passes") && (
                <p className="ad-problem" role="alert">
                  {problems.get("passes")}.
                </p>
              )}
            </div>
            <div className="adr-prices">
              <div aria-hidden="true">
                <span>Pass</span>
                <span>Dollars</span>
                <span>Naira</span>
                <span>Live hours</span>
                <span>Practices</span>
                <span>Free screenshots</span>
                <span>On sale</span>
              </div>
              {saved.passes.map((p, i) => {
                const cents = small(draft.text[`passes.${i}.usdCents`]);
                return (
                  <div key={p.days}>
                    <b>
                      {[passTier(p.days), passDays(p.days)].filter(Boolean).join(", ")}
                      {!Number.isNaN(cents) && <small>{`$${(cents / p.days / 100).toFixed(2)} a day`}</small>}
                    </b>
                    {field(`passes.${i}.usdCents`, `${p.days}-day pass in dollars`, "$", true)}
                    {field(`passes.${i}.ngnKobo`, `${p.days}-day pass in naira`, "₦", true)}
                    {field(`passes.${i}.liveHours`, `Live hours in the ${p.days}-day pass`, undefined, true)}
                    {field(`passes.${i}.practices`, `Practices in the ${p.days}-day pass`, undefined, true)}
                    {field(
                      `passes.${i}.freeScreenshots`,
                      `Free screenshots in the ${p.days}-day pass`,
                      undefined,
                      true,
                    )}
                    <input
                      type="checkbox"
                      role="switch"
                      className="ad-switch"
                      aria-label={`${p.days}-day pass on sale`}
                      checked={draft.onSale[i]}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          onSale: d.onSale.map((on, at) => (at === i ? e.target.checked : on)),
                        }))
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <div className="ad-card">
            <div>
              <h2>Video in each plan</h2>
              <p className="ad-note">
                Part of the price, never sold on its own. Recording is free; these are the longest one video can be, how
                many can be downloaded, and the room for copies kept online. 1,000 MB is 1 GB.
              </p>
            </div>
            <div className="adr-prices adr-video">
              <div aria-hidden="true">
                <span>Plan</span>
                <span>Longest, minutes</span>
                <span>Downloads</span>
                <span>Online space, MB</span>
              </div>
              {[
                { at: "freeVideo", name: "Free" },
                ...saved.passes.map((p, i) => ({
                  at: `passes.${i}`,
                  name: [passTier(p.days), passDays(p.days)].filter(Boolean).join(", "),
                })),
              ].map(({ at, name }) => (
                <div key={at}>
                  <b>{name}</b>
                  {field(`${at}.videoMinutes`, `Longest video in minutes, ${name}`, undefined, true)}
                  {field(`${at}.videoDownloads`, `Videos to download, ${name}`, undefined, true)}
                  {field(`${at}.videoSpaceMb`, `Online space in MB, ${name}`, undefined, true)}
                </div>
              ))}
            </div>
          </div>
          <div className="ad-card adr-limits">
            {limit(
              "freePractices",
              "Free practices",
              "How many each person gets without a pass. Each pass adds its own.",
            )}
            {limit(
              "screenshotMinutes",
              "Minutes for an extra screenshot",
              "Live time each one takes once the free ones in a pass are used. 0 takes nothing.",
            )}
            {limit("nairaPerDollar", "Naira to one dollar", "Only for adding up totals in this dashboard.", "₦")}
          </div>
        </section>

        <section {...panel("limits")}>
          <div className="ad-card">
            <div>
              <h2>Daily limits for each person</h2>
              <p className="ad-note">A limit stops new use until tomorrow. Nothing saved is removed.</p>
            </div>
            <div className="adr-limits">
              {LIMIT_KEYS.map((k) => limit(`limits.${k}`, LIMIT_LABEL[k], LIMIT_ABOUT[k]))}
            </div>
          </div>
          <div className="ad-card">
            <h2>For Recall as a whole</h2>
            <div className="adr-limits">
              {limit(
                "monthlyCapCents",
                "Monthly Claude limit",
                "For everyone together. When it is used up, Recall uses its built-in questions and feedback until the 1st.",
                "$",
                "cap",
              )}
              {limit(
                "onlineVideos",
                "Online videos for each person",
                "How many one person may keep at a time. A lower number deletes nothing. It only stops new ones.",
                undefined,
                "videos",
              )}
            </div>
          </div>
        </section>

        {dirty && (
          <div className="ad-savebar">
            <span role="status">
              {!parsed.success
                ? `Fix the fields marked in ${TABS.filter((t) => wrong.has(t.id))
                    .map((t) => t.label)
                    .join(" and ")}.`
                : changes.length
                  ? `${changes.length} ${changes.length === 1 ? "change" : "changes"} not saved`
                  : "Nothing to save."}
            </span>
            <Button onClick={() => setDraft(toDraft(saved))}>Undo changes</Button>
            <Button type="submit" variant="primary" disabled={!changes.length}>
              Save changes
            </Button>
          </div>
        )}
      </form>
      <AdminDialog
        open={open}
        title="Save these changes?"
        body="They apply in Recall straight away."
        confirmLabel="Save"
        pendingLabel="Saving…"
        askCode
        onClose={() => setOpen(false)}
        onConfirm={(code) => saveRecallSettingsAction(parsed.success ? parsed.data : null, version, code)}
      >
        <ul className="ad-changes">
          {changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </AdminDialog>
    </>
  );
}
