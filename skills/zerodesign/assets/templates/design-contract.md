---
name: System specimen
version: alpha
description: Working specimen of the ZeroDesign contract. Replace every value with the approved direction's.
colors:
  # Primitive layer: the only literal colours in the repo. Screens and components never use it directly.
  palette:
    paper: "#ffffff"
    mist: "#f7f8fa"
    ink: "#182333"
    slate: "#48576b"
    line: "#8a94a3"
    cobalt: "#174ea6"
    cobaltDeep: "#123c80"
    rust: "#a51d2d"
  # Semantic layer: roles named for their job. Every role points at the palette.
  canvas: "{colors.palette.mist}"
  surface: "{colors.palette.paper}"
  text: "{colors.palette.ink}"
  muted: "{colors.palette.slate}"
  stroke: "{colors.palette.line}"
  primary: "{colors.palette.cobalt}"
  primaryPressed: "{colors.palette.cobaltDeep}"
  onPrimary: "{colors.palette.paper}"
  error: "{colors.palette.rust}"
typography:
  display:
    fontFamily: system-ui, sans-serif
    fontSize: 2.5rem
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.02em
  title:
    fontFamily: system-ui, sans-serif
    fontSize: 1.5rem
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: -0.01em
  body:
    fontFamily: system-ui, sans-serif
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0em
  label:
    fontFamily: system-ui, sans-serif
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: 0em
spacing:
  xs: 0.25rem
  sm: 0.5rem
  md: 1rem
  lg: 1.5rem
  xl: 2.5rem
rounded:
  control: 0.5rem
  card: 0.75rem
motion:
  duration:
    instant: 70ms
    quick: 110ms
    short: 150ms
    medium: 240ms
    long: 400ms
    signature: 700ms
  easing:
    productive:
      standard: cubic-bezier(0.2, 0, 0, 1)
      entrance: cubic-bezier(0, 0, 0.38, 0.9)
      exit: cubic-bezier(0.2, 0, 1, 0.9)
    expressive:
      standard: cubic-bezier(0.4, 0.14, 0.3, 1)
      entrance: cubic-bezier(0, 0, 0.3, 1)
      exit: cubic-bezier(0.4, 0.14, 1, 1)
  # Purpose-named behaviours (design.md's motion shape) built from the scale. An ...Exit never outlasts its ...Enter.
  stateChange:
    duration: "{motion.duration.quick}"
    delay: 0ms
    timingFunction: "{motion.easing.productive.standard}"
  surfaceEnter:
    duration: "{motion.duration.medium}"
    delay: 0ms
    timingFunction: "{motion.easing.productive.entrance}"
  surfaceExit:
    duration: "{motion.duration.short}"
    delay: 0ms
    timingFunction: "{motion.easing.productive.exit}"
# Component tokens bind roles to parts. Every text-on-background pair here is contrast-checked.
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.onPrimary}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: 0.75rem
  button-primary-pressed:
    backgroundColor: "{colors.primaryPressed}"
    textColor: "{colors.onPrimary}"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
  field-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.error}"
    typography: "{typography.label}"
  divider:
    backgroundColor: "{colors.stroke}"
    height: 1px
  page:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.muted}"
---
# Design contract (DESIGN.md)

Copy this file to `DESIGN.md` and derive every value and rule from the approved direction in the [system stage](../../prompts/04-system.md). The front matter is a working specimen, not an approved brand. Values live only here; `design-tokens` generates CSS, TypeScript and the catalog, and `design-check` fails the build when this contract and the repo disagree. "Story" means the Storybook story that renders the state.

Rules for the prose:

- Every countable claim (a ratio, a character count, a contrast, a duration) is either checked by `design-check` or a test, or left out. A number nobody can satisfy teaches agents to ignore the prose.
- Each rule that came from `taste.md` cites its rule ID (T1, D2, …), and that ID's status is current in [Taste rules](#taste-rules).
- Name values by job (`primary`, `muted`), never by appearance (`blue`, `grey2`), except in `colors.palette`.

## Overview

- Audience / task / completion:
- Route and adjacent surfaces:
- The approved direction in one paragraph, and what it grows from in the brand (`brandRoot`):
- Primary action and first-glance priority:

### Taste rules

Every rule from `taste.md` and the direction gate. Status is `confirmed`, `superseded by <decision>` or `open`; a superseded rule is never cited as a reason.

| Rule | Status | Evidence |
| --- | --- | --- |
| T1 | confirmed | taste board P1, pick 2a |

### Revisions

Every value an owner gate changed after the direction was approved, so no value is unexplained.

| Date | Gate and owner's words | Before → after | Derivation |
| --- | --- | --- | --- |
| 2026-01-01 | system: "카드 모서리가 너무 둥글어" | `rounded.card` 1rem → 0.75rem | snapped to the 4px grid |

## Colors

Two layers. `colors.palette` holds the only literal colours; every other colour is a role that points at it. Screens and components use roles (`var(--color-text)`); `primary` is the key colour of the main action, as design.md expects. Never `var(--color-palette-*)`. A new need gets a new role, not a palette reach-through. A dark theme is `colors.dark`: every role again, each pointing at a palette colour; `design-tokens` emits it as the same role properties under `prefers-color-scheme: dark` and `[data-theme="dark"]`, and `design-check` checks the component pairs in both themes.

| Role | Job | Pairs with (min contrast) |
| --- | --- | --- |
| text | body copy on `surface` and `canvas` | surface 4.5:1 |
| stroke | control borders and dividers that define a shape | surface 3:1 |

## Typography

Named levels with family, size, weight, line height and tracking. Adjacent levels differ visibly; display tracking tightens. Per-width changes are a nested group or a `clamp()` size, stated here with the widths.

- Families, licences, subsets and the language each covers:
- Measure (line length) per text role:
- Per-language rules (e.g. Korean `word-break: keep-all`):

## Layout

| Width or transition | Region order / alignment | Reflow or density change | Primary action location | Observable acceptance |
| --- | --- | --- | --- | --- |

- Spacing increment (4px grid), containers, gutters and edges:
- Density targets per width (row height, visible items):

## Elevation & Depth

Shadows and surface layering live in `components.*` tokens; name which surfaces lift, by how much, and when.

## Shapes

Radius roles (`rounded.*`) and which parts use which. Nested radii shrink by the padding between them.

## Motion & Micro-interaction

The six `motion.duration.*` tokens are the only duration scale. Components animate through purpose-named behaviours (`motion.stateChange`, `motion.surfaceEnter`, `motion.surfaceExit`, …) that pick from it: `var(--motion-surface-exit-duration)`, never a raw scale step chosen ad hoc. `motion.easing.productive.*` serves frequent task feedback; `motion.easing.expressive.*` serves the one or two signature sequences. Repeated daily interactions stay below 150 ms; exits are faster than entrances. One focal point at a time; stagger by reading hierarchy. Reduced motion keeps every piece of information and the task without spatial travel.

Name two or three behaviours from the brand idea. Each row states both directions: what opens must say how it closes.

| Named behaviour | Brand idea / user effect | Enter: trigger, duration, easing | Exit: trigger, duration, easing | Interruption | Reduced-motion substitute | Story / animatic |
| --- | --- | --- | --- | --- | --- | --- |

## Voice & Content Strategy

- Voice, casing and punctuation in UI copy, per site language:
- Content bounds: longest title, empty values, missing images:
- Facts come from the brief only; nothing invented.

## Components

Only what the brief's pages need, inventoried from the approved direction's screens. Each component takes values from `generated/tokens.css` and lives in `src/components/`.

One block per component, in this shape; `design-index` builds `llms.txt` from these lines.

**Button** — the one action a region asks for: primary for the main task, secondary beside it.

- When to use: submitting, confirming, starting the region's task.
- When not to use: navigation (use a link); toggling a setting.
- Slots, variants and combinations that are not allowed: one primary per region; no icon-only primary.
- Keyboard, focus and semantics: native `button`; Enter and Space; visible focus ring.
- Motion trigger and reduced-motion outcome: pressed colour within `motion.duration.instant`; unchanged.

### State matrix

The matrix is the source of truth for states; a story never introduces a state the matrix does not list. Every component in `src/components/` has a row (folders starting with `_` are private parts). A cell is `n/a`, `not reachable` (with the reason), `via <Child>` when a child component's row owns the state, or a reachable state. A reachable state needs a story whose ID contains that state's word (`hover`, `focus`, `disabled`, `loading`, `empty`, `error` or `recover`, `permission`), or names its story ID in the cell. Write full story IDs in backticks; `--shorthand` is not an ID.

| Component | Normal | Hover | Focus | Disabled | Loading | Empty | Error / recovery | Permission | Story IDs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Button | primary, secondary | yes | yes | yes | n/a | n/a | n/a | n/a | `components-button--primary`, `components-button--hover`, `components-button--focus`, `components-button--disabled` |

### Accessibility exceptions

Every story with `a11y: { test: 'todo' }` or `'off'` is listed here with the reason and the date it will be fixed; anything unlisted fails `design-check`. Write "None." when there are none.

| Story file | Export | Reason | Fix by |
| --- | --- | --- | --- |

## Do's and Don'ts

At least three named refusals, each with the reference or decision that motivated it.

- Don't use glass, glow blobs or gradient text (taste T3: owner disliked both glass candidates).
- Don't reach into `colors.palette` from components; add a role.
- Don't add a value outside this file; regenerate instead.
- Do keep one primary action per screen.

## Imagery

- Role per section: image, scene, product UI, illustration, data or deliberate typography.
- Subject, medium, lighting and grading derived from the approved direction:
- Desktop/mobile crop, focal point, aspect ratio and text-safe area:
- Alternative text, decorative treatment and loading priority:
- Asset IDs and source/licence/prompt/model provenance in `assets.json`:

## Verification

| Flow or decision | Setup, viewport and input | Expected result | Evidence to collect |
| --- | --- | --- | --- |

## Scene budget

Use real-time 3D only when interaction or a changing viewpoint needs it. Record the target device before implementation; software-rendered lab FPS is not device evidence. Keep primary content and actions usable without WebGL.

| Scene / asset ID | Target device and browser | FPS floor | Maximum texture size | Fallback image / alt | Load budget | Lab evidence | Device evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
