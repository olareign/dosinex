/*
 * The look of every Dosinex email: one frame, one button, one set of colours. It lives here, not in the web app, because
 * the API sends some of them too (reminders). Pure strings: tables and inline styles, because mail apps ignore
 * stylesheets and CSS variables.
 */

/** Light-theme colours. The web app's `brand-tokens.test.ts` fails if they drift from styles/tokens.css. */
export const BRAND_TOKENS = {
  paper: "#ffffff", // --paper-raised: a CV prints on white-ish paper
  ink: "#0f172a",
  inkMuted: "#475569",
  rule: "#cbd5e1",
  hairline: "#e2e8f0",
  blueprint: "#4338ca",
  hivisInk: "#b42318",
  cured: "#15803d",
  page: "#fafafd", // --paper: the ground behind panels (email body)
  paperSunken: "#f1f2fa",
  onBlueprint: "#ffffff",
} as const;

const T = BRAND_TOKENS;

export type EmailContent = { subject: string; html: string; text: string };

const SANS = "Helvetica, Arial, sans-serif";
export const MONO = "'Courier New', Courier, monospace";

/** Escapes a value for HTML text or a double-quoted attribute. */
export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
}

export const label = (text: string) =>
  `<span style="font-family:${MONO};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${T.inkMuted};">${escapeHtml(text)}</span>`;

export function button(href: string, text: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:${T.blueprint};">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 22px;font-family:${SANS};font-size:15px;font-weight:bold;color:${T.onBlueprint};text-decoration:none;">${escapeHtml(text)}</a>
</td></tr></table>`;
}

export type EmailLogo = { name: string; file: string; width: number; height: number };
const DOSINEX_LOGO: EmailLogo = { name: "Dosinex", file: "dosinex-logo-email.png", width: 123, height: 26 };

/**
 * Frame shared by every email: header strip, body, footer. `origin` is where the logo file is served from; the alt
 * text stands in for it in mail apps that block images.
 */
export function layout({
  origin,
  preheader,
  body,
  footer,
  logo = DOSINEX_LOGO,
}: {
  origin: string;
  preheader: string;
  body: string;
  footer: string;
  /** Another product's own logo, served from the same `origin`. */
  logo?: EmailLogo;
}) {
  const home = escapeHtml(origin.replace(/\/$/, ""));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(logo.name)}</title></head>
<body style="margin:0;padding:0;background:${T.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${T.page};"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:${T.paper};border:1px solid ${T.rule};">
<tr><td style="padding:12px 24px;border-bottom:1px solid ${T.rule};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td><a href="${home}" style="text-decoration:none;"><img src="${home}/brand/${logo.file}" alt="${escapeHtml(logo.name)}" width="${logo.width}" height="${logo.height}" style="display:block;border:0;font-family:${SANS};font-size:15px;font-weight:bold;color:${T.ink};"></a></td>
</tr></table></td></tr>
<tr><td style="padding:32px 24px;font-family:${SANS};font-size:16px;line-height:1.6;color:${T.ink};">${body}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid ${T.hairline};font-family:${SANS};font-size:12px;line-height:1.5;color:${T.inkMuted};">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

export const h1 = (text: string) =>
  `<h1 style="margin:0 0 16px;font-family:${SANS};font-size:28px;line-height:1.15;font-weight:bold;color:${T.ink};">${escapeHtml(text)}</h1>`;
export const p = (html: string, extra = "") => `<p style="margin:0 0 16px;${extra}">${html}</p>`;
