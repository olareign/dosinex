# Plans and features (admin)

`/admin/plans`, Owner only. Every save needs a fresh authenticator code and is written to the admin history.

## What the Owner controls

| Setting | Default | Where it is enforced |
|---|---|---|
| Price and "on sale" for each pass | ₦1,500, ₦3,000, ₦7,500, ₦20,000 | API checkout |
| Projects on a page (free, Pro) | no limit | saving a draft |
| Tailored CVs kept (free, Pro) | 3, 10 | saving a tailored CV |
| AI tailorings a day (free, Pro, Claude) | 5, 15, 20 | `/api/tailor` |
| Recruiter trial days | 14 | sign-up |
| Assessment candidates (trial, paid month) | 5, 10 | sending an assessment |
| Features: CV tailoring, CV import AI, recruiter AI, assessments, payments | all on | the server, at each use |

## Rules

- One row in `platform_settings` (migration 0014). No row means the defaults above, which match what the code did before.
- A limit only stops new items. Nothing already saved is removed.
- A payment already started keeps the price it was created with.
- Pages read a cached copy that is cleared on save. Enforcement reads the database every time.
- The number of days in each pass is fixed in code.

## Release order

Apply migration 0014, then deploy the API, then the web.
