"use client";

import { ADMIN_ROLE_LABELS, ADMIN_ROLE_NOTES, ADMIN_ROLES, type AdminRole } from "@dosinex/shared";
import { Check, Copy, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  disableAdminAction,
  enableAdminAction,
  inviteAdminAction,
  inviteAgainAction,
  resetTwoStepAction,
  setRoleAction,
  type InviteResult,
} from "@/app/(platform)/admin/team-actions";
import type { AdminResult } from "@/app/(platform)/admin/guard";
import { Button } from "@/components/sp/Button";
import { AdminDialog } from "./Dialog";

/** What just happened, and the link to pass on when the email could not be sent. */
function Said({ result }: { result: InviteResult | AdminResult | null }) {
  const [copied, setCopied] = useState(false);
  if (!result?.ok || !result.message) return <span className="ad-result" role="status" aria-live="polite" />;
  const link = "link" in result ? result.link : undefined;
  return (
    <div className="ad-said" role="status">
      <span>{result.message}</span>
      {link && (
        <span className="ad-said-link">
          <input
            className="sp-input"
            readOnly
            value={link}
            aria-label="Invitation link"
            onFocus={(e) => e.target.select()}
          />
          <Button
            icon={copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            onClick={async () => {
              await navigator.clipboard.writeText(link);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </Button>
        </span>
      )}
    </div>
  );
}

export function InviteAdmin({ startOpen }: { startOpen: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [was, setWas] = useState(startOpen);
  const [form, setForm] = useState({ name: "", email: "", role: "manager" as AdminRole });
  const [fields, setFields] = useState<Partial<Record<string, string>>>({});
  const [result, setResult] = useState<InviteResult | null>(null);
  // The header's button brings people here with ?invite=1, also when they are already on this page.
  if (was !== startOpen) {
    setWas(startOpen);
    if (startOpen) setOpen(true);
  }

  const set = (key: "name" | "email", value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setFields((f) => ({ ...f, [key]: undefined }));
  };
  const text = (key: "name" | "email", label: string, placeholder: string, type: string) => (
    <div className="sp-field">
      <label htmlFor={`invite-${key}`}>{label}</label>
      <input
        id={`invite-${key}`}
        type={type}
        className="sp-input"
        value={form[key]}
        onChange={(e) => set(key, e.target.value)}
        placeholder={placeholder}
        maxLength={key === "name" ? 120 : 254}
        autoComplete="off"
        aria-invalid={fields[key] ? true : undefined}
        aria-describedby={fields[key] ? `invite-${key}-error` : undefined}
      />
      {fields[key] && (
        <span id={`invite-${key}-error`} className="sp-field-error">
          {fields[key]}
        </span>
      )}
    </div>
  );

  return (
    <>
      <Button variant="primary" icon={<Plus size={18} aria-hidden="true" />} onClick={() => setOpen(true)}>
        Invite sub-admin
      </Button>
      <Said result={result} />
      <AdminDialog
        open={open}
        wide
        title="Invite a sub-admin"
        body="They get an email with a link that works once, for 24 hours. They choose a password and connect an authenticator app."
        confirmLabel="Send invitation"
        pendingLabel="Sending…"
        askCode
        onClose={() => {
          setOpen(false);
          setFields({});
          if (startOpen) router.replace("/admin/team");
        }}
        onConfirm={async (code) => {
          const r = await inviteAdminAction(form, code);
          if (r.ok) {
            setResult(r);
            setForm({ name: "", email: "", role: "manager" });
          } else setFields(r.fields ?? {});
          return r;
        }}
      >
        <div className="ad-two">
          {text("name", "Full name", "Bisi Ade", "text")}
          {text("email", "Email", "bisi@company.com", "email")}
        </div>
        <RolePicker name="invite-role" value={form.role} onChange={(role) => setForm((f) => ({ ...f, role }))} />
      </AdminDialog>
    </>
  );
}

function RolePicker({ name, value, onChange }: { name: string; value: AdminRole; onChange: (r: AdminRole) => void }) {
  return (
    <fieldset className="ad-roles">
      <legend>What they can do</legend>
      {ADMIN_ROLES.map((role) => (
        <label key={role} className={role === value ? "is-on" : undefined}>
          <input type="radio" name={name} value={role} checked={role === value} onChange={() => onChange(role)} />
          <span>
            <b>{ADMIN_ROLE_LABELS[role]}</b>
            <small>{ADMIN_ROLE_NOTES[role]}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export type MemberView = {
  id: string;
  name: string;
  role: AdminRole;
  state: "waiting" | "active" | "off";
  twoStep: boolean;
};

type Ask = "role" | "two-step" | "off" | "on" | "again";

/** The buttons beside one person. Each says what it will do first, and asks for a fresh code. */
export function MemberActions({ member }: { member: MemberView }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [role, setRole] = useState<AdminRole>(member.role);
  const [result, setResult] = useState<InviteResult | AdminResult | null>(null);
  const { id, name } = member;

  const dialogs: Record<
    Ask,
    {
      title: string;
      body?: string;
      label: string;
      danger?: boolean;
      run: (code: string) => Promise<InviteResult | AdminResult>;
    }
  > = {
    role: { title: `Change what ${name} can do`, label: "Save role", run: (c) => setRoleAction(id, role, c) },
    "two-step": {
      title: `Reset ${name}'s two-step sign-in?`,
      body: "For a lost phone. They are signed out, their old codes stop working, and they connect an app again at the next sign-in. Make sure it is really them asking.",
      label: "Reset it",
      danger: true,
      run: (c) => resetTwoStepAction(id, c),
    },
    off: {
      title: member.state === "waiting" ? `Cancel ${name}'s invitation?` : `Turn off ${name}'s access?`,
      body:
        member.state === "waiting"
          ? "Their link stops working. You can turn their access back on later."
          : "They are signed out at once and can't get back in until an Owner turns it on again. What they did stays in Admin history.",
      label: member.state === "waiting" ? "Cancel invitation" : "Turn off",
      danger: true,
      run: (c) => disableAdminAction(id, c),
    },
    on: {
      title: `Turn ${name}'s access back on?`,
      body: "They get the same role as before.",
      label: "Turn on",
      run: (c) => enableAdminAction(id, c),
    },
    again: {
      title: `Send ${name} a new invitation?`,
      body: "The old link stops working. The new one works once, for 24 hours.",
      label: "Send it",
      run: (c) => inviteAgainAction(id, c),
    },
  };
  const current = ask ? dialogs[ask] : null;
  const button = (key: Ask, label: string, danger = false) => (
    <Button
      size="sm"
      variant={danger ? "ghost" : "default"}
      className={danger ? "cms-danger" : undefined}
      onClick={() => {
        setResult(null);
        setRole(member.role);
        setAsk(key);
      }}
      aria-label={`${label}: ${name}`}
    >
      {label}
    </Button>
  );

  return (
    <div className="ad-member-actions">
      {member.state === "off" ? (
        button("on", "Turn on")
      ) : (
        <>
          {member.state === "waiting" && button("again", "Send again")}
          {button("role", "Change role")}
          {member.state === "active" && member.twoStep && button("two-step", "Reset two-step")}
          {button("off", member.state === "waiting" ? "Cancel" : "Turn off", true)}
        </>
      )}
      <Said result={result} />
      <AdminDialog
        open={ask !== null}
        wide={ask === "role"}
        title={current?.title ?? ""}
        body={current?.body}
        confirmLabel={current?.label ?? ""}
        danger={current?.danger}
        askCode
        onClose={() => setAsk(null)}
        onConfirm={async (code) => {
          if (!current) return { ok: false };
          if (ask === "role" && role === member.role)
            return { ok: false, error: `Choose a role other than ${ADMIN_ROLE_LABELS[role]}.` };
          const r = await current.run(code);
          if (r.ok) setResult(r);
          return r;
        }}
      >
        {ask === "role" && <RolePicker name={`role-${id}`} value={role} onChange={setRole} />}
      </AdminDialog>
    </div>
  );
}
