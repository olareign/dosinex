# Billing (Paystack)

## How it works

1. The person picks a plan on **Plan** (`/dashboard/billing` or `/recruit/billing`).
2. The server creates a `payments` row (status `pending`, amount in kobo from `content/billing.ts`) and asks Paystack
   to start a checkout (`lib/paystack.ts`). The person pays on Paystack's own page; card details never touch Dosinex.
3. Paystack sends them back to the Plan page with `?reference=…`, **and** calls our webhook.
4. Both paths call `settlePayment` (`lib/billing.ts`), which asks Paystack's verify API itself. Only `success`, in
   `NGN`, for exactly the stored amount and reference, counts. Then one SQL statement moves the row to `paid` and adds
   the days (to time still left), and only if the row was still `pending`. So a duplicate webhook or a reload never
   adds days twice.
5. Wrong amount or currency: row goes to `review`, nothing is granted, logged for a person to check.
6. Paystack not answering: row stays `pending`; the webhook answers 503 so Paystack retries.

## Plan names, the tag and receipts

- Professionals buy **Pro Starter** (7 days), **Pro Plus** (30) or **Pro Elite** (90). The names live in `PRODUCTS`
  (`packages/shared/src/billing.ts`) and are used everywhere: Plan, landing page, pricing, emails, admin. Prices are set
  in Admin, Plans & features, and every page follows them.
- `planTag()` in the same file decides the tag on the dashboard: the longest pass still running, and nothing once
  `pro_until` has passed. Someone moved to Pro by hand gets a plain "Pro" tag with no countdown.
- A payment gets its receipt number (`RCT-000001`) in the statement that marks it paid (`payments.store.ts`), so numbers
  have no gaps and an unpaid checkout never takes one. Payments made before numbers existed were numbered by
  `0020_receipts.sql`. Demo payments have none.
- `GET v1/me/billing/plan` and `GET v1/me/billing/payments/:reference/receipt` answer for the caller only; anything else
  is 404. The PDF is `/api/receipts/[reference]` on the site (private, never cached). Admin, Payments shows and searches
  the number.
- Paystack adds its own `reference` to our return address, so the page receives it twice. `returnedReference()` reads the
  first; reading it as one value made a successful payment say "We could not find that payment" (25 December 2026).

## Setup

- `PAYSTACK_SECRET_KEY` in Vercel (sk_live_ in production). A test or malformed key switches payments off with an error in the logs; the rest of the site keeps running.
- Paystack dashboard → Settings → API Keys & Webhooks → Webhook URL: `https://dosinex.com/api/paystack/webhook`.
- Without the key, the Plan pages say "Payments are not switched on yet" and nothing can be bought.

## What is verified

Tested against a mock Paystack, not a live account: 11 unit tests (amounts, races, wrong amount/currency/reference,
failed/abandoned/unclear, recruiter vs talent) and 5 webhook tests (signature over exact bytes, altered body, other
events, retry). Also clicked through end to end in a local browser with a fake Paystack (pay → return → Pro active;
reload → "already on your account", days unchanged).

**The one manual live check before turning it on:** with the live key and webhook set, buy the ₦1,500 pass on your own
account, confirm Plan shows Pro until 7 days from now and Paystack's dashboard shows the webhook delivered with 200.

## Planned: assessment allowances (not built)

Agreed 28 Nov 2026, see [assessments.md](assessments.md). Each recruiter plan includes a monthly number of assessment
candidates (trial 5, Recruiter 10, Business 50). Over the allowance, per-candidate credits will be sold as a one-off
Paystack payment through the same `startCheckout` / `settlePayment` path, so the same verify-before-grant rule applies.
Allowances are counted from sent invitations in the database, reset on the plan's own monthly date, and checked in the
same transaction that sends the invitations so two sends cannot overrun it.
