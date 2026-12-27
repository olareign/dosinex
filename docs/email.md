# Emails

Every email goes through one door on each side: `apps/web/lib/email.ts` and `apps/api/src/email/mailer.ts`.

## What happens to an email

1. Resend sends it.
2. When Resend answers 429 (the day, the month or the second is full), Gmail takes over at once.
3. When Gmail is full, off or not set up, the email waits in `outgoing_emails` and goes out by itself later.

An email that is no use later (a password reset link, an admin invitation or reset) never waits: it is refused, and the
caller deals with it as before. Any other problem from Resend does **not** go to Gmail, because the email may already have
gone.

Only the web app talks to Gmail. Render's free servers block the ports it needs, so the API puts the email in the waiting
list and calls `POST /api/mail/send-waiting` with a token signed by `INTERNAL_API_SECRET`.

Waiting emails are sent when the API asks (straight after keeping one, then every ten minutes from its Redis queue when
`JOBS_ENABLED=true`), by the daily job at 03:45 UTC (Resend's day starts again at midnight UTC), and by the button in the
admin. The list itself is in Postgres, not Redis: Redis only says when to look, so a restart loses nothing.

## Always true

- One email is claimed in the database before it is sent, so two workers never send it twice.
- No clear answer means "May have gone". It is never sent again unless an Owner says so.
- The words are encrypted, the admin never shows them, and they are wiped once the email is sent or removed.
- After three days a waiting email is given up on. Finished ones leave the list after 30 days.

One rare case can still give someone two: the API got no answer from Resend for a Recall email, Resend did send it, and by
the next try the limit was reached, so Gmail sends it.

## Setting up Gmail

1. Use a Gmail account of your own, best a new one for this only. Switch on 2-Step Verification.
2. In that Google account, open App passwords and make one.
3. In Vercel, on the `dosinex` project: `GMAIL_USER` (the full address) and `GMAIL_APP_PASSWORD` (the 16 letters). Deploy.

A mistake here only switches the backup off and shows in the admin; it never stops the site. Backup emails come from the
Gmail address under the name Dosinex, and replies go to `SUPPORT_EMAIL` or the person who wrote.

## Admin

`/admin/emails`, Owners only: sent today by each service, what is waiting, what did not go out, the switch for Gmail, Send
me a test email (through Gmail, to the Owner who pressed it, not counted), Try again, Remove and Send waiting emails now. Problems show in the menu and in "Needs your attention", which also says when
Gmail has taken over and when emails are waiting.

## What is verified

Tested against stand-ins for Resend and Gmail and a real Postgres. **Not** tested against a real Gmail account. Before
relying on it: press Send me a test email on the live Emails page and check that it arrives.
