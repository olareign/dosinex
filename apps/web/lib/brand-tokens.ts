import { BRAND_TOKENS } from "@dosinex/shared";

/**
 * Light-theme colours for places that can't read CSS variables: the CV PDF, the OG image and emails.
 * `brand-tokens.test.ts` fails if these drift from styles/tokens.css.
 */
export { BRAND_TOKENS };

/** Token each mirror entry must equal, in the light ("sheet") theme. */
export const BRAND_TOKEN_SOURCE: Record<keyof typeof BRAND_TOKENS, string> = {
  paper: "--paper-raised",
  ink: "--ink",
  inkMuted: "--ink-muted",
  rule: "--rule",
  hairline: "--hairline",
  blueprint: "--blueprint",
  hivisInk: "--hivis-ink",
  cured: "--cured",
  page: "--paper",
  paperSunken: "--paper-sunken",
  onBlueprint: "--on-blueprint",
};
