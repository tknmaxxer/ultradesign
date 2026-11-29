# Craft checklist

What separates a page a skilled studio made from one that looks amateur or AI-made. Run it on every render before the owner sees it: boards, directions, Storybook, page. Each item says what to look at and how to check it. A failed item is fixed, not explained.

No item alone makes a page good. Text is not the enemy and imagery is not the cure; motion does not fix a flat page. The checklist removes tells; the taste rules and the direction supply character.

## Type

- **A real scale.** Every size on the page comes from the type scale in `DESIGN.md`; adjacent levels differ clearly (about 1.25× or more), and display sizes are a decisive step above body, not 10% bigger. Check: list computed `font-size` values on the page; anything off-scale fails.
- **Display type is set, not typed.** Large headings get negative tracking and tight line height (about 1.0–1.15); body gets 1.5–1.7. Default `line-height: normal` on a 64px heading fails.
- **Measure.** Body lines run about 45–75 Latin characters, about 25–40 Hangul characters. Full-width paragraphs at 1440 fail.
- **Korean and Japanese.** `word-break: keep-all` (Korean), `line-break: strict`, no single syllable or particle alone on the last line of a heading; check every heading at 390 and between.
- **Rags and orphans.** No one-word last line in headings or short paragraphs (`text-wrap: balance` on headings, `pretty` on body, then look).
- **Two families at most,** each with a job; weights limited to what the scale uses. Fallback fonts do not cause visible layout shift on load.
- **Numerals, quotes, dashes.** Tabular figures where numbers align, real quotation marks and dashes, no "--" or straight quotes in display text.

## Layout and rhythm

- **One grid.** Edges align to a column grid; text blocks, images and rules share left edges. Check with a grid overlay at 1440 and 768; near-misses (2–8px off) fail.
- **Spacing from the scale,** and spacing means something: space within a group is smaller than space between groups. Equal gaps everywhere read as a template.
- **Not everything centred.** Centred stacks of heading → paragraph → button on every section are the strongest template tell. Centre only where symmetry is the idea.
- **Varied section frames.** The same frame ("heading, sentence, three cards") twice in a row fails. Each section's frame comes from its job.
- **One P1 per screen.** In each viewport one thing is clearly seen first; if two things compete, one shrinks.
- **Density matches the genre.** Editorial and studio pages breathe; tools and data pages pack. Wrong density for the genre reads as amateur either way.
- **Responsive is a redesign, not a squeeze.** At 390 the hierarchy still holds; nothing is just scaled down; touch targets ≥44px; no horizontal scroll.

## Colour and surface

- **Roles, not decoration.** Every colour is a semantic token with a job. One accent, used rarely; accent on everything means nothing.
- **AI tells:** purple-to-blue gradients, glowing blobs, glassmorphism without a reason, neon on near-black, gradient text. Each fails unless the brand fixes it.
- **Pure #000 on #fff** for large areas reads harsh; use the system's ink and paper.
- **Contrast** meets WCAG AA for text (4.5:1 body, 3:1 large) and 3:1 for focus rings and control borders.
- **Shadows and radius are consistent:** one radius family, few shadow levels, no stacked shadow + border + tint on the same box.

## Components and detail

- **No pill badges, tinted chips or icon-in-a-circle feature boxes** as default decoration. Status and emphasis come from position and type.
- **Cards only where things are cards** (separate, clickable items). Boxing every paragraph is a template tell.
- **Icons:** one set, one stroke weight, sized to the text they sit with. Emoji as icons fail.
- **States exist:** hover, focus-visible (designed, not the browser default), active, disabled where reachable. A link without a hover state fails.
- **Finished edges:** favicon, page title, OG image, 404, selection colour, scrollbar not broken by layout, no console errors.

## Imagery

- **Real over generic.** Real work, product, people, documents beat stock and generic illustration. A generated image is a marked stand-in until replaced.
- **One image language:** same treatment (crop, colour, grain, border) across the page.
- **Image role is a job:** each image shows something the visitor needs to see. Decorative filler images fail.
- **No empty boxes:** a frame with an icon and two words is an empty box.

## Copy

- **Specific, not generic.** "Empower", "seamless", "unlock", "elevate", "innovative solutions", "~를 혁신합니다" fail unless quoted from the owner. Every claim names what, for whom, how.
- **Lists of three everywhere** is a tell. Use the real count.
- **Headings say the point,** not a label ("Our services").
- **Length follows the job.** Cut sentences that repeat the heading; keep sentences that answer the visitor's question.

## Motion

- **Purpose per motion:** orient, explain, give feedback, or set the mood once. "Fade up on every section" fails.
- **Productive motion is fast** (under about 200ms); expressive motion is reserved for one or two moments.
- **Easing from the system,** never linear for movement; exits faster than entrances.
- **No motion blocks reading or action;** content is visible without waiting; reduced motion has a substitute.
- **A static page is not automatically better.** If the direction calls for motion and none is there, the page reads unfinished.

## Axes

The dimensions to vary in contrast pairs and to describe a direction. Change one per pair.

| Axis | Ends to contrast |
| --- | --- |
| Type class | grotesk · neo-grotesk · humanist sans · serif (high or low contrast) · mono · expanded/condensed display |
| Size contrast | flat (display ≈ 2× body) · steep (display ≥ 4× body) |
| Weight and tracking | light, open · heavy, tight |
| Alignment | centred · left-aligned on a grid · asymmetric |
| Grid and whitespace | strict columns, generous margins · dense modular · free composition |
| Density | airy · packed |
| Image role | photo · product UI · illustration · data/figure · pure type · none |
| Colour temperature | warm paper · neutral · cool |
| Accent | none · one rare accent · strong colour field |
| Detail | hairline rules · borders/boxes · nothing |
| Radius | square · small · round |
| Texture | flat · grain/print texture |
| Motion amount | none · subtle · expressive |
| Motion register | crisp, mechanical · soft, eased · springy |
