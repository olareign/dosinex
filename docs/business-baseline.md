# Dosinex business baseline (v1.0, 27 Nov 2026) — working summary

The owner's Master Business Handoff Document v1.0 is the source. This file keeps its decisions and open questions next
to the code so engineering work can be checked against them. Section numbers refer to that document.

**Positioning.** An AI-powered professional identity, portfolio and talent-discovery platform for all professions.
"Prove your work. Establish your professional identity. Get discovered." Not a job board, agency or ATS.

## Confirmed decisions (§39)

1. AI-powered professional identity and talent discovery platform.
2. All professions from day one.
3. Personalised professional pages.
4. Portfolios and proof of work are central.
5. AI-assisted profile creation is core.
6. Existing AI CV generation and tailoring stays and improves.
7. Professionals download tailored CVs and apply independently.
8. Professionals can contact recruiters directly.
9. Recruiters can proactively discover and approach professionals.
10. One central AI assistant with specialised capabilities.
11. An AI Sourcing Assistant for recruiters.
12. Candidate summaries, matching, shortlisting and comparison.
13. No end-to-end application management at first.
14. Not an ATS at first.
15. Two-sided freemium SaaS.
16. Separate talent and recruiter subscriptions.
17. Recruiter sourcing productivity is a major commercial opportunity.
18. A free entry experience matters in Nigeria.
19. Improve the existing app; do not rebuild by default.
20. Validate with about 3–5 organisations.

**AI rules (§12):** never fabricate qualifications, history, certificates, achievements, skills or experience; users
approve generated content; recruiters own hiring decisions; matching is evidence-based, not an unexplained score.

**Pricing hypotheses (§15):** Recruiter Starter ₦20,000/month, Business from ₦50,000/month. Provisional.

## Additions agreed after v1.0

| Date | Decision |
|---|---|
| 28 Nov 2026 | **Recruiter workspace:** roles with a fixed pipeline (Saved, Contacted, Replied, Interviewing, Offer, Hired / Not a fit) that only the recruiter moves. This refines #13–14: still not an applicant tracker, no applications or job posts, but recruiters can track the people they sourced. See [recruiter-workspace.md](recruiter-workspace.md). |
| 28 Nov 2026 | **Assessments:** recruiters can send people in a role an assessment of any kind (objective questions, written answers, file tasks, document review; coding and design tasks next; camera-based integrity later). AI drafts and suggests marks; the recruiter confirms every mark and decides. Taking an assessment is free for professionals. See [assessments.md](assessments.md). |

## Revenue model (current)

| Who | Free | Paid |
|---|---|---|
| Professionals | Page, CV downloads, enquiries, standard AI tailoring, taking assessments | **Pro pass** ₦1,500 / 7 days, ₦3,000 / 30 days, ₦7,500 / 90 days (no auto-renew). Later: practice tests and skill badges. |
| Hiring teams | 14-day trial: search, shortlist, messages, 1 assessment for up to 5 people | **Recruiter** ₦20,000 a month: up to 10 assessment candidates a month. **Business** from ₦50,000 a month: several seats, 50 candidates a month, coding, design and strict-integrity tasks. **Credits** for candidates over the allowance (about ₦500 each, to be costed). |

All prices are proposals until tested with the pilot organisations. Cost drivers to watch: AI tokens (drafting and
marking), file storage, and in Phase B code execution.

## Still to validate (§40)

Market size, priority segments, competitor reality, final prices, willingness to pay (both sides), AI usage limits,
trial length, assessment costs per candidate (AI, storage, code runs) and the right allowances, infrastructure and operating budget, CAC, revenue projections, legal classification of sourcing
(recruiter licensing), legal basis for monitoring candidates during assessments (NDPA 2023), AI matching and marking quality, retention.

## Competitors to study (§17)

NetMe, cvis.app, QERO, iSabi, Jobberman, Eazyply, Elevait, Findworka. Treat marketing claims as unverified.

See [audit-2026-11-27.md](audit-2026-11-27.md) for how the code stands against this, and
[decisions.md](decisions.md) for the choices made while building.
