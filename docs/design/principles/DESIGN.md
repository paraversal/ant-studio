<!-- kit:principles@1.0.0 — library file, do not edit. Update with: kit update principles -->
# Design principles

Binding for everything kit makes: the playground, the components, and every screen of
every app. Read this before UI work; check the result against
[`CHECKLIST.md`](CHECKLIST.md) before handing it back.

The rules are **ranked**. When two pull apart, the lower one gives way: 1 outranks 12.
An app may add rules of its own in `docs/design/README.md`; it never weakens one of
these.

## 1. Usable and accessible first

Everything works for everyone, in light and dark: WCAG AA contrast (4.5:1 for text, 3:1
for icons and field edges), a label on every icon-only control, the whole app from the
keyboard, visible focus, and reduced motion respected. The app follows the system's
light/dark choice by default and offers a setting to override it.

**Rules out:** unlabelled icon buttons; actions reachable only by hover or a pointer;
`outline: none` with nothing in its place; focus that is only a browser default on one
theme and invisible on the other; contrast checked only in light mode; a motion effect
that is the only signal that something happened.

**Instead:** a visible label, or an accessible name plus a tooltip on icon-only controls;
a keyboard handler for every pointer handler; a two-pixel focus ring in a colour from the
token contract, offset from the control; check both themes; make the state change happen
whether or not the animation plays.

## 2. Feedback within 100 ms, always visibly working

Every action answers within about 100 ms. A busy button shows it and cannot fire twice.
Long work streams partial results that stay usable while the rest arrives.

**Rules out:** a blank screen or a frozen control while work runs; a button that fires
twice because nothing disabled it; a spinner with no name on work that takes a minute;
a screen that waits for the slowest source before showing anything; an error that
replaces the partial result instead of sitting beside it; a shimmer or a sweeping
gradient as a loading state.

**Instead:** the button shows its busy state and ignores a second press; long work
streams stages, batches and finished pieces; loading is visual — an opacity pulse, pins
arriving, a line drawing itself — with a word or two at most ("Places", "Routing"), never
a sentence; partial results stay on screen with a short warning when one source fails.

## 3. Show, don't tell

The interface shows the thing. Text is for names, numbers and the few decisions that
need words.

**Rules out:**

- captions or subtitles that explain what a view is for ("A place for all of your recipes"
  under "Home");
- helper sentences under inputs whose purpose is obvious;
- placeholder text written as instructions;
- headers that announce results ("Here are your results", "We found 3 walks for you");
- narrated empty states;
- step-by-step onboarding copy, "Tip:" boxes and section intros;
- labels that repeat what an icon or a number already says ("Distance:" beside `4.2 km`);
- loading states written as sentences;
- errors that explain the history of the failure instead of what to do next.

**Instead:** the screen with nothing in it *is* the empty state, plus the action that
fills it; labels name things; errors say what happened and what to do next in one line.
A hint line is allowed only when it carries data (`= 1.234,50 €`, `~9 tickets`) or when
the words alone don't say what to type.

## 4. Flat and calm

Depth comes from 1 px rules and a sunk tone, not from light and shadow. Nothing glows,
sweeps or floats on a drop shadow.

**Rules out:** `linear-gradient()`, `radial-gradient()` and `conic-gradient()` anywhere,
including skeleton shimmers and button sheens; `box-shadow`, except
`var(--shadow-over-image)` for a mark that must read on top of a picture; blurred or
translucent "elevation" panels; coloured edge strips on cards, rows or callouts (the
"fingernail": `border-left: 3px solid`, a narrow coloured `div` used the same way).

**Instead:** a 1 px rule, a tone from the surface roles, and whitespace. Floating things —
menus, popovers, toasts — get a rule and the raised surface. A status shows with the thing
itself: a dot, the icon's colour, or the text.

## 5. Rules and whitespace instead of cards

A card is a unit of work that carries several related facts. Anything smaller goes
inline.

**Rules out:** a card that holds one figure; a row of KPI tiles; a card per field; a
"stat" block whose only content is a number and a label.

**Instead:** the lone figure goes in a header row, a table, beside a sparkline, or in a
sentence. A table with hairlines and whitespace often replaces the card entirely.

## 6. Colour has a job

Every colour is a role from the token contract. A role means the same thing in every app
and every theme.

| Role | Job |
| --- | --- |
| `bg` | window and page background |
| `bg-inset` | wells, sidebars, code blocks |
| `surface` | cards and panels |
| `surface-raised` | menus, popovers, toasts, hovered rows |
| `border` | dividers and outlines |
| `selection` | selected text and selected row background |
| `fg` | body text |
| `fg-muted` | labels and secondary values |
| `fg-subtle` | placeholders and disabled text, never body copy |
| `accent` | **the one** selected or active thing, and the primary action — nothing else |
| `on-accent` | text and icons drawn on an accent fill |
| `link` | hyperlinks |
| `info`, `success`, `warning`, `error` | results and status |
| `field` | input fill |
| series colours | fills for data, never text |

**Rules out:** two accents competing on one screen; accent on a heading, an icon or a
border that is not the active thing; `success` and `error` as decoration; series colours
as text; a raw hex value in a component; storing hover, pressed or disabled as separate
colours.

**Instead:** reserve `accent` for the selection and the primary action; use `warning` for
what needs doing, `success` and `error` for what happened; derive hover, pressed and
disabled from the role (lighter, darker, transparent); use series colours only for data
fills.

## 7. One typeface, chosen on purpose

One family, self-hosted, at two weights — regular (400) and semibold (600) — and at most
six sizes.

**Rules out:** a second display face; monospace as decoration; letter-spaced all-caps
labels; a font from a CDN (`fonts.googleapis.com`, `fonts.bunny.net`, any remote
`@font-face`); a font on the banned list in [`fonts.json`](fonts.json); more than two
weights in use; a size that exists only on one screen.

**Instead:** pick one family from `fonts.json`'s vetted list or another self-hosted
family that is not banned; ship it with `@fontsource` or as files; use the app's scale
from its design README, where every size has a job.

## 8. One design system, tokens only

Every colour, size, space, radius, duration and curve is a `var(--…)` from the token
contract. A value the contract lacks is added to it and documented; it is never written
into a component.

**Rules out:** raw hex, `px`, `ms` or `cubic-bezier()` in a component; a "just this once"
local variable; a second spacing scale; a component that hard-codes the value of a token
it should read.

**Instead:** read the contract; if the value isn't there, add it to the contract and to
the app's design README, then use it. A test fails when a component names a token that
doesn't exist.

## 9. Numbers read well

Figures are tabular, right-aligned in columns, and written the same way everywhere:
one sign convention, one unit convention, locale-aware formatting.

**Rules out:** proportional digits in a column that updates; centred amounts; `€ 1.234,50`
in one place and `1.234,50 €` in another; a hand-rolled thousands separator; mixed
precision in one column (`2.5`, `10.00`).

**Instead:** `font-variant-numeric: tabular-nums`; a formatter that follows the app's
locale; a leading sign that always means the same thing; units after the number, the same
way in every view.

## 10. Desktop apps feel like apps

A desktop window is not a web page. Editing and detail open in a right-hand panel;
routine work never opens a modal; the main actions have shortcuts, shown on their
buttons; the window itself doesn't rubber-band.

**Rules out:** a modal dialog to edit a row, a setting or a name; a centre-screen
"wizard" for routine work; shortcuts nobody can discover; selectable chrome text
(sidebars, labels, buttons); an elastic overscroll at the end of a list; a page that
scrolls the whole window when only the content should scroll.

**Instead:** a panel on the right, with the page giving way as it opens; shortcuts on the
buttons (`⌘↵`, `N`) and in the menu; body `user-select: none` with selection restored on
inputs and tables; `overscroll-behavior: none` and an inner scroll container.

## 11. Functional, but fun

Small moments of delight, tied to something the person just did. It is a hobby tool, not
an enterprise dashboard.

**Rules out:** confetti on every save; a looping animation beside numbers someone is
reading; a joke that needs a caption; delight that delays the next click; the same
animation for every action, so none of them feels like anything.

**Instead:** one or two moments where they answer the action — a number rolling to its
new value, a panel springing open, a stamp on the one rare finish. Keep them small,
keep them out of the way, and cut them under reduced motion.

## 12. Private by default

Local-first. Nothing about the person leaves the machine unless that *is* the feature.

**Rules out:** fonts, icons, analytics or crash reporting fetched from a third party; a
User-Agent that describes the person or their data; real names, addresses or places in
fixtures and sample data; a committed `.env`, data directory or personal data export.

**Instead:** ship every asset with the app; send a generic `<app>/<version>` when a
request is part of the feature; use invented, neutral sample content; read secrets from
the environment at run time and keep `.env` out of the repo.

## Character

Every app writes its own character in `docs/design/README.md`, starting from
[`app-design-template.md`](app-design-template.md). A character is:

- one sentence with a metaphor — "a well-kept paper ledger at a community event";
- the few hand-made touches that carry the metaphor — a highlighter for selection, tally
  marks, a typeface with a single-storey _a_;
- one line on what the app must not feel like — corporate, a sci-fi spaceship, a
  spreadsheet.

The character settles what the principles leave open: a radius, a highlight, the wording
of one button. It never weakens a principle. An app without a character reads as a
generic dashboard, which is the thing every app must not be.

## Design to code

The design file is the reference for look and feel, not for data. Stores, names and
counts in it are placeholders.

1. Keep `UI.fig` local and gitignored. Open it with OpenPencil.
2. Its variables become `tokens.css` with OpenPencil's `design_to_tokens` (format
   `css`); replace the whole generated block rather than editing a colour by hand. A
   token test fails when a component names a token that doesn't exist.
3. The `/design` page shows every token and component from the real code. Compare it
   with the design file's system frame, in light and dark.
4. A departure from a frame is written down in the app's `docs/design/README.md`:
   the screen, what differs, why.
5. Install the typeface before opening `UI.fig`. Without it, OpenPencil downloads a
   Google Fonts subset that holds only the characters it needs, with renumbered glyphs,
   and text comes out garbled. If that happens: quit OpenPencil, purge the cached
   subsets, reshape every text layer, then open and save the file once.

To add a component: look at the frame first and use its values; style only with tokens;
give every icon-only control a label; add it to the `/design` page; run the app's check
and tests.

## Origin

- `mammoth:docs/UI_GUIDELINES.md`: ground rules 1–7, the loading-state requirements and
  the privacy rules from its implementation plan.
- `lancelot:docs/design/README.md`: character, ground rules, colour semantics and layout;
  `lancelot:app/src/lib/styles/base.css` for the desktop-window rules.
- `hells-kitchen:docs/DESIGN.md`: the design-to-code workflow, token discipline and the
  steps for adding a component.
- `mood-engine:skills/themes/SKILL.md`: the theme role contract and the theme-change
  fade carried into [`MOTION.md`](MOTION.md).
