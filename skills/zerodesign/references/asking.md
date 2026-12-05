# Asking the owner

The owner supplies facts and points at things. You supply the design knowledge. He should never need a design word to answer.

## Three kinds of ask

| Kind | Tool action | When | He answers with |
| --- | --- | --- | --- |
| Fact question | `ask` | Something no file or tool can tell you: who visits, what they must do, what is true about the business | Words |
| Board | `board` | Any taste decision: references, contrast pairs, directions, a disputed spot | Numbers or IDs, any words optional |
| Gate | `gate` | The stage artifact is ready | Go ahead, or where it is off |

One pending item at a time. End the turn after opening it.

## Boards

- **Rendered options only.** Each option is a screenshot, a rendered page or a recording, numbered or lettered on the board. A text description of a design is not an option.
- **Same frame.** Same width, same crop, same content where it is our content. Hide brand names and URLs until after the pick when they would bias it.
- **Board size.** The [first reference board](../prompts/02-taste.md) targets 12–20 options on one board; do not pad it with broken captures to reach 12. All later boards take 2–9 options.
- **First board: rate, then submit.** Use the local rated board, not a chat poll. Skipped cards are not neutral scores. A submission records evidence, not a gate approval.
- **Recommend one.** Mark it and give one plain line why. He may ignore it.
- **The question says how to answer**, in his language, and that reasons are optional: "줄마다 더 나은 쪽 하나씩 골라 주세요. 이유는 안 쓰셔도 됩니다."
- **Resolve as `picked`** with the option IDs, a verbatim quote of his reply, and the extraction: the rule the pick supports and the board it came from. Record the row in `decisions.md`.

## When he says "별로"

A dislike without a reason is a complete, useful answer. Never ask why, never ask him to describe what he wants instead. Instead:

1. Guess the two or three most likely causes using the [craft checklist](craft.md) and the [axes](craft.md#axes).
2. Render contrast pairs on the same content, each changing exactly one of those things. Both sides competent; a pair where one side is plainly broken teaches nothing.
3. Board them. His picks tell you which cause it was. If he dislikes both sides, the cause is elsewhere: move to the next axis, or render a third option that removes what both sides share.
4. Write the result as a rule with its evidence. Stop after four boards on one question and record what remains unresolved.

## Fact questions

- One at a time, in plain words, in his language. At most three before the brief gate.
- Open: who, when, what happened, what must the visitor do. The tool rejects yes/no and menu shapes here because a fact is described, not picked.
- Vague words ("신뢰감 있게", "고급스럽게") in a fact answer are not chased with a ladder of questions. They go to the taste stage as a board: show three renders that read that word differently and let him point.
- Where the brand already lives (a site, a logo, colours, a design repo) is a fact. Ask it when `brand-scan` finds nothing; never ask which colours he likes.
- Unknown facts stay marked as open or hypothesis in the artifact. Never invent price, dates, numbers, names or clients.

## Gates

- Show the artifact on the share, one line on why it fits the brief, up to five things to look at, one question.
- The question invites him to point at a place, not to explain: "걸리는 곳이 있으면 위치만 짚어 주세요. 없으면 진행."
- **Approval** is his own words saying to go ahead ("진행", "좋아", "go"). Record it with a verbatim quote. Your recommendation, a resume command or silence is not approval.
- **A pointed spot** ("여기 별로", "이 글자") is a revision: restate it as element → visitor effect → expected state, then, unless the fix is obvious, resolve it with a contrast-pair board before changing the artifact. Reopen the gate with the change.

## Record

Every ask is a row in `decisions.md`: what was shown or asked | his verbatim reply | extraction. A rule without a reply behind it is a hypothesis and is labelled so.
