# Recruiter workspace (feature spec)

Status: **designed on the canvas (28 Nov 2026), awaiting the owner's approval to build.**

Three places: **Home**, **Find talent**, **Roles**.

- **Role** = a brief plus its pipeline. It replaces separate saved searches and the shortlist; today's shortlist moves
  into a role called "Shortlist" when this ships, so nothing is lost.
- **Pipeline stages (fixed):** Saved, Contacted, Replied, Interviewing, Offer, then Hired or Not a fit. Only the
  recruiter moves people; sending a message moves Saved to Contacted with Undo. Every move is kept as history.
- **Find talent:** plain-words brief → understood filters as removable chips → results list with a profile panel beside
  it (how they match with proof, AI summary for the role, skills, projects, experience) → "Add to <role>" in one click.
- **Home:** to do today (replies, follow-ups due 5 days after a message, interviews, people no longer available), four
  numbers, roles with a pipeline bar, new matches from a daily re-run of each role's brief.
- **Assessments** sit inside a role; see [assessments.md](assessments.md).
- Accessibility: keyboard (↑ ↓, Enter, A, /), a Move menu for every drag, stage names always in words, 44px targets.
