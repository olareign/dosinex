# Demo

"Explore Dosinex" on the sign-in page opens the real product with made-up data, as a professional (Tolu Bankole) or a
recruiter (Kemi Adeyemi, Brightpath Talent (demo)), among six demo professionals from different fields. A bar on every
demo screen switches side, resets the demo, or leaves.

## Rules (and where they are enforced)

- On only when `DEMO_ENABLED=true` (`lib/demo.ts`, `lib/auth.ts` "demo" provider).
- Demo accounts have no password; the only way in is the demo button, which refuses non-demo accounts. Password reset
  is refused for the demo email domain (`lib/password-reset.ts`).
- Demo page addresses start with `demo-`, which nobody can claim (`OnboardingInput`). They never appear on Featured or
  in the sitemap (`listSiteSlugs`), are `noindex`, and are disallowed in robots.txt.
- A demo recruiter only finds demo pages; a real recruiter never finds them (`lib/discovery.ts`, `is_demo` join).
- No email (`lib/enquiry.ts`), no payments (`startCheckout`) from the demo.
- Reset deletes only demo rows (demo prefix / demo email domain / `is_demo`) and reseeds through the real stores and
  `publish`. Daily at 03:30 UTC (`/api/cron/demo`, vercel.json) and from the demo bar.
- Seed data is in `content/demo-seed.ts`; all fictitious, emails on the reserved `.invalid` domain, zero phone numbers.
  **A new feature updates the seed in the same change.**

## Assessments and the recruiter workspace (built)

The recruiter demo has three roles with people in several pipeline stages, the old shortlist shown as a "Shortlist"
role, one sent message (so Messages and the reply rate show), and one assessment with a recruiter's message and a
24-hour reminder, with submitted, in-progress and not-started attempts. The demo professional has an open invitation.
Nothing is emailed (reminders skip demo people), AI marking uses the same daily limit, and reset clears it all.

The demo professional is eight days into Pro Plus, so the plan tag, the Plan page and a receipt can be seen, with one
payment that did not go through. Its AI tailoring stays on the free engine.

## What is verified

12 tests in `lib/demo.test.ts` (seed, idempotent seed, isolation both ways, opt-in, Featured/sitemap, reserved address,
no email, no payment, no password sign-in, reset touches demo rows only, refuses when off). Clicked through locally:
both entry buttons, switch, leave, search, summary, draft, shortlist, Leads.
