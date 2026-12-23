# Referrals

People share a code; when someone joins with it, the person who shared it earns a reward. Everything is set by an Owner
at **Admin → Referrals** and nothing needs a release. While switched off, nobody sees any part of it.

## What an Owner controls

| Setting | Choices |
| --- | --- |
| Referrals | On or off |
| What the referrer gets | A fixed amount, a share of the first payment, money off their own next pass, or free Pro days for every N people |
| When a referral counts | When the person first pays (default), or when they sign up |
| How money is given | The team sends it and marks it as paid (default), or it becomes credit off the next pass |

Owners change the rules. Finance can see the list and mark money as paid. Both need an authenticator code to act.

## Rules that always hold

- One referrer per person, for good. Never yourself, never someone you referred. Demo accounts and suspended pages can't refer.
- A referral keeps the "when it counts" rule it was made under. A reward keeps the value it had when earned.
- One reward per referral, however often a payment is confirmed: `countReferral` claims and rewards in one transaction.
- Rewards come off a checkout in the API, never in the browser: the best single discount, then whole credits that fit,
  leaving at least ₦100 to pay. If two open checkouts hold the same reward, the newer one keeps it and paying the older
  one goes to "Needs a check".
- Switching referrals off stops new rewards. Credit and discounts already earned still work.
- Marking as paid records only the exact amount the admin saw. Dosinex never moves money.

## Idempotency

Every API write made for a signed-in person carries an `Idempotency-Key`. `apps/api/src/idempotency` runs it once and
gives repeats the first answer; keys last a day. Paystack's webhook and media uploads carry no person, so they rely on
the payment reference and the upload ticket.

## Where it lives

`packages/shared/src/referrals.ts` (rules, used by both apps), migrations 0015 and 0016, `apps/web/lib/store/referrals.ts`
(lists and marking as paid), `apps/web/lib/referrals.ts` (sign-up and pop-up).

## Not covered yet

Recruiter accounts can't refer or be referred. Counting at sign-up can be abused with fake accounts.
