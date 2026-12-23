import { STATUS_LABEL, type InviteStatus } from "@/content/assessments";
import type { PublishState } from "@/content/cms";
import type { UserPlan } from "@/content/schemas";
import type { Tone } from "@/lib/admin-dashboard";
import type { AssessmentStatus, PaymentStatusName, RecruiterStatus } from "@/lib/store/admin-hiring";

/** Red needs someone now, amber soon, green is done, blue is information, grey is waiting or closed. Always with a word. */
export function Chip({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`ad-chip ad-chip--${tone}`}>{children}</span>;
}

const STATUS: Record<PublishState, { label: string; tone: Tone }> = {
  live: { label: "Published", tone: "blue" },
  changes: { label: "Published, edits waiting", tone: "blue" },
  unpublished: { label: "Not published", tone: "grey" },
  suspended: { label: "Suspended", tone: "grey" },
};

export function StatusTag({ status }: { status: PublishState }) {
  return <Chip tone={STATUS[status].tone}>{STATUS[status].label}</Chip>;
}

export function PlanTag({ plan }: { plan: UserPlan }) {
  return <span className={plan === "pro" ? "ad-plan ad-plan--pro" : "ad-plan"}>{plan === "pro" ? "Pro" : "Free"}</span>;
}

const RECRUITER: Record<RecruiterStatus, { label: string; tone: Tone }> = {
  paid: { label: "Paid", tone: "green" },
  trial: { label: "Free trial", tone: "blue" },
  ended: { label: "Access ended", tone: "grey" },
  suspended: { label: "Suspended", tone: "grey" },
};
export const RecruiterTag = ({ status }: { status: RecruiterStatus }) => (
  <Chip tone={RECRUITER[status].tone}>{RECRUITER[status].label}</Chip>
);

const ASSESSMENT: Record<AssessmentStatus, { label: string; tone: Tone }> = {
  draft: { label: "Not sent", tone: "grey" },
  open: { label: "Open", tone: "blue" },
  closed: { label: "Closed", tone: "grey" },
};
export const AssessmentTag = ({ status }: { status: AssessmentStatus }) => (
  <Chip tone={ASSESSMENT[status].tone}>{ASSESSMENT[status].label}</Chip>
);

const PAYMENT: Record<PaymentStatusName, { label: string; tone: Tone }> = {
  paid: { label: "Paid", tone: "green" },
  pending: { label: "No answer yet", tone: "amber" },
  review: { label: "Needs a check", tone: "red" },
  failed: { label: "Not completed", tone: "grey" },
};
export const PaymentTag = ({ status }: { status: PaymentStatusName }) => (
  <Chip tone={PAYMENT[status].tone}>{PAYMENT[status].label}</Chip>
);

const INVITE_TONE: Record<InviteStatus, Tone> = {
  invited: "grey",
  accepted: "blue",
  declined: "grey",
  in_progress: "blue",
  submitted: "green",
  expired: "grey",
};
export const InviteTag = ({ status }: { status: InviteStatus }) => (
  <Chip tone={INVITE_TONE[status]}>{STATUS_LABEL[status]}</Chip>
);
