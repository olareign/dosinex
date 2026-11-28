# Public site review, 28 Nov 2026

A review of the public site and sign-up funnel from four seats: business analyst, product analyst, business developer and
product manager. It lists what was changed in this round, what only the owner can supply, and what to build next, in
order of impact. Nothing here is invented: a page or claim that needs a fact we do not have is listed under "Needs the
owner", not written.

## Changed in this round

| Area | Change | Why |
| --- | --- | --- |
| Top navigation | Added **Use cases**; added **Start hiring** next to Sign in and Create your page | The nav only served professionals. Hiring teams are the paying side and had no entry in the header |
| Footer | Rebuilt around the business model: For professionals, For hiring teams, Made for everyone, Help and account, Legal | The old columns described a free portfolio tool, not a two-sided product with passes and a recruiter plan |
| Footer pricing strip | Free for good, Pro from ₦1,500, ₦20,000 a month after 14 days free, paid through Paystack | Price and payment method are the two things a buyer looks for before signing up. Values come from `content/billing.ts` |
| Footer calls to action | "Create your page" and "Start hiring" | Both audiences convert from the footer |
| "Made for everyone" links | Each opens its own group on the use-cases page (`/use-cases#engineers`, and so on) | Every link used to land at the top of the same page |
| Use-cases photos | Replaced the old Lagos scenery and stock set with photographs of people at work; deleted the old files | Owner request. The people photographs match the audiences the cards describe |
| FAQ | Removed the claim that a project shows "a stock photo for the category" | It stopped being true when the fallback photos were purged |
| Sitemap | Added `/hiring` | The hiring page was missing from search engines' list |
| Support email | "Email support" appears in the footer when `SUPPORT_EMAIL` is set | Uses the address the terms and privacy pages already use |

## Needs the owner (facts we do not have)

1. **A support email**: set `SUPPORT_EMAIL` in Vercel. Until then the footer, terms and privacy pages have no contact route.
2. **Company details**: legal name, registered address and registration number. Needed for an About page, the terms and
   Paystack's business checks.
3. **Refund and cancellation wording** for passes and the recruiter plan, and whether invoices need a VAT line.
4. **Recruiter licensing** (Labour Act) before recruiters message talent at scale, and **data-protection contact** under
   the NDPA 2023 (a named person or office for access and deletion requests).
5. **Investor or press material**, if an "IR" or press link is wanted in the footer: the audience, what it should
   contain, and who owns it.

## Build next, by impact

**Trust and safety (highest risk for a public platform)**
- *Report this page*: a link on every public page and a queue in the admin console. Today there is no way to flag
  abuse, impersonation or a takedown request, and the terms promise one.
- *Recruiter verification*: show a verified company on messages to professionals. Professionals decide whether to
  reply based on who is writing; today a recruiter is only an email address.
- A short **Security and data** page (what is stored, what is never shown to recruiters, AI data use). The FAQ answers
  this in pieces; hiring teams and cautious professionals look for one page.

**Revenue**
- *Team seats* for the recruiter plan (an agency or HR team of three to ten) and a **quarterly or annual** price.
  One seat at ₦20,000 a month caps revenue per account and invites sharing a login.
- *Receipts and invoices* in the account for every payment. Companies cannot claim a cost without one.
- *Win-back and expiry emails*: a pass ending in three days, a trial ending in two. The pass model never renews by
  itself, so these emails are the renewal channel.

**Growth**
- A landing page per use case (`/use-cases/engineers` and so on), each with its own search title and example page.
  The anchors added now are the first step.
- *Share cards*: a preview image for each public page, so a shared link looks like a person, not a URL.
- A referral link: one free week of Pro for each professional a user brings who publishes a page.

**Measurement**
- A funnel report from the activity log: visits, sign-ups, pages published, first enquiry, first purchase, recruiter
  trial started, first shortlist, first message, first purchase. Without it, price and copy changes cannot be judged.

**Product**
- Public *changelog* or "What's new": a cheap way to show the product is alive.
- A short **For agencies and schools** page only once there is a plan to sell to them.

## Not verified

Everything above was checked against the code, not a live audience. No user research, analytics or competitor pricing
was available in this review; the revenue suggestions are hypotheses to test in the pilot.
