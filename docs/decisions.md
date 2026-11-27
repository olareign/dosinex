# Decisions log

Decision | Choice | Why / who

## Revenue and discovery round (27 Nov 2026, branch `feat/revenue-and-discovery`)

Settled with defaults because the owner said "build it now". Each can be changed later.

| Decision | Choice | Why / who |
|---|---|---|
| How talent pays | One-off passes (7/30/90 days), no auto-renew | Paystack subscriptions are card-only; many Nigerian buyers pay by transfer/USSD. Passes work with every channel. |
| Talent prices | ₦1,500 / ₦3,000 / ₦7,500 | Local CV tools charge ₦500–₦1,500 per use; freelancers ₦3k–₦15k. Under ₦2,500 Paystack waives its ₦100 fee. **Proposal; test it.** |
| Recruiter price | ₦20,000 / 30 days after a 14-day trial | From the baseline (§15). **Proposal.** Team plans by email for now. |
| What Pro adds | 10 saved tailored CVs (free 3); 15 AI tailorings a day (free 5); Claude when its key works | Only things that exist. Old pricing copy promised a custom domain, insights and footer removal; removed. |
| Being found by recruiters | Opt-in per page, off by default | NDPA 2023: being searched by employers is a separate use from a public page. |
| What recruiters see | The public page minus email, phone, WhatsApp, private details, referees | Contact goes through Leads; the professional decides to reply. |
| Matching | Whole-word matching with stated evidence and listed gaps; no score shown | Baseline §11B: evidence-based, explainable. In memory up to 5,000 pages (`DISCOVERY_SCAN_MAX`). |
| Semantic search | Not yet | Not useful until there are many profiles; revisit past ~2,000 discoverable pages. |
| AI provider for sourcing | Groq (same key as tailoring); everything has a non-AI fallback | Cheapest; the product still works if AI is off or over its limit. |
| Recruiter limits | 60 AI runs and 25 messages per day | Cost control and anti-spam. Limiter fails closed. |
| Recruiter account | Separate table, same sign-in; one email is either a page owner or a recruiter | Simplest; a person who needs both uses two emails. |
| Demo | `is_demo` flag + reserved `demo-` address prefix; no password; no email, payments or indexing; daily reset 03:30 UTC | Rule book "Demo mode". Live code checks only the flag/prefix. |
| Migration number | 0007 (0006 is reserved for the separate-admin branch) | Both branches can ship in either order. |
| Paystack test key in production | Payments switched off and logged, site keeps running | **Deviation** from the rule book ("refuse to boot"): a typo in one key must not take every page down. A test key still can never take payments in production. |

## Open questions

- VAT: do invoices need a VAT line (and registration) before volume? Paystack's receipt is the only receipt today.
- Refund policy wording for passes (terms page).
- Recruiter licensing (Labour Act) before recruiters can message talent at scale — legal advice.
- Real price tests: run the pilot at the proposed prices and adjust.

## Rollout (when the owner says go)

1. Apply `apps/web/db/migrations/0007_billing_recruiters_demo.sql` to production Neon. **Done 27 Nov 2026.**
2. In Vercel: `PAYSTACK_SECRET_KEY` (sk_live_…), `DEMO_ENABLED=true`, `CRON_SECRET`. **Done by the owner 27 Nov 2026.**
3. In Paystack: webhook URL `https://dosinex.com/api/paystack/webhook`.
4. Push the branch to `main` (Vercel deploys).
5. Do one real ₦1,500 purchase and confirm the pass appears; refund it from the Paystack dashboard if wanted.
