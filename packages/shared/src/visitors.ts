import { z } from "zod";

/*
 * The visitor figures on the admin dashboard: what the API reads from Google Analytics and the Visitors page shows.
 * Google Analytics counts only people who said yes to it, so these are lower than the real numbers.
 */

/** The Google Analytics properties. Not secret: without a key that Google accepts, they open nothing. */
export const VISITOR_SITES = {
  dosinex: { label: "Dosinex", property: "571607088" },
  recall: { label: "Recall", property: "571594101" },
} as const;
export const VISITOR_DAYS = [7, 30, 84] as const;
export const VisitorQuery = z.object({
  site: z.enum(["dosinex", "recall"]).default("dosinex"),
  days: z.coerce
    .number()
    .pipe(z.union([z.literal(7), z.literal(30), z.literal(84)]))
    .default(30),
});
export type VisitorQuery = z.infer<typeof VisitorQuery>;
export type VisitorSite = VisitorQuery["site"];

const Now = z.object({ now: z.number(), before: z.number() });
export const VisitorReport = z.object({
  /** On the site in the last 30 minutes. */
  live: z.number(),
  /** The last day in `byDay`, as YYYY-MM-DD in Nigeria. */
  today: z.string(),
  visitors: Now,
  views: Now,
  signUps: Now,
  payments: Now,
  /** Naira, whole. */
  income: Now,
  visitorsByDay: z.array(z.number()),
  viewsByDay: z.array(z.number()),
  pages: z.array(z.object({ name: z.string(), n: z.number() })),
  sources: z.array(z.object({ name: z.string(), n: z.number() })),
  countries: z.array(z.object({ name: z.string(), n: z.number() })),
  devices: z.array(z.object({ name: z.string(), n: z.number() })),
  searches: z.array(z.object({ name: z.string(), n: z.number() })),
  links: z.array(z.object({ name: z.string(), n: z.number() })),
  /** Scrolled to the end, sent a form, played a video, downloaded a file. */
  actions: z.array(z.object({ name: z.string(), n: z.number() })),
});
export type VisitorReport = z.infer<typeof VisitorReport>;
export type VisitorAnswer = { state: "ok"; report: VisitorReport } | { state: "not_set_up" } | { state: "refused" };
