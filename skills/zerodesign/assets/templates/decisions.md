# Decisions and evidence

Private run record. Keep the owner's words verbatim in his language. Label what he said (fact), what you read from it (inference) and what you assumed (hypothesis).

## Asks

One row per fact question and per board. A board row lists what was shown and the owner's evidence: a verbatim reply or a link to `ratings.json`. The extraction says what the evidence supports; whole-screen ratings do not prove an individual rule.

| # | Stage | Kind (`question` / `board`) | Shown or asked | Reply or rating receipt | Picked or rated | Extraction |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

## Gate log

One entry per gate opening and per owner reply. Approval is recorded only with a verbatim quote.

| Gate | Opened | Artifact | Reason (one line, tied to the brief) | Reply (verbatim) | Outcome (`approved` with quote / `revise` / `follow_up`) | Revision (element → visitor effect → expected state) |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

## Supporting skills

| Stage | Skill and revision | What it changed | Evidence |
| --- | --- | --- | --- |
| | | | |

## Libraries

One row per need looked up before building it. Unstyled or themeable by tokens; a library's own theme is not a value source.

| Need | Considered (with links) | Chosen | Why, or why none | Licence |
| --- | --- | --- | --- | --- |
| | | | | |

## Review rounds

| Round (0 = baseline, 1–3 = fix and replay) | Method (`remorsearch` / `fallback`) | Reviewer (`independent` / `self`) | Report | Open findings |
| --- | --- | --- | --- | --- |
| | | | | |

Findings: element → visitor effect → expected state, with reproduction, device and input.

## Evidence ledger

Four rows kept apart. A blank row is stated as blank, never implied. Only the owner fills the last row (OMP: `/zd real-user <note>`).

| Evidence | Status | What it is | Where |
| --- | --- | --- | --- |
| Agent task success | | Brief tasks completed by an agent in the browser, per state and width | |
| Automated checks | | design repo tests, `visual-qa.py`, `text-only-lint`, `originality-check`, craft checklist pass; lab numbers labelled lab | |
| Owner approval | | Gate approvals and board picks with quotes | |
| Real-user validation | not done | Real visitors completing the tasks, run by the owner | |

## Open risks

- Item, why it matters, what would settle it:
