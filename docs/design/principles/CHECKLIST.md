<!-- kit:principles@1.0.0 — library file, do not edit. Update with: kit update principles -->
# Checklist

What a reviewer goes through before a UI change is done. `[lint]` can be checked
mechanically (`kit lint` from phase 2, or the matching grep by hand); `[look]` needs eyes
on the running app. One line per check. The principles are ranked, so a finding higher in
[`DESIGN.md`](DESIGN.md) outranks one lower down.

## Usable and accessible first

- [ ] `[look]` Body text is at least 4.5:1 against its background, in light and dark; icons and field edges are at least 3:1.
- [ ] `[lint]` Every icon-only `<button>` has an accessible name (`aria-label` or text).
- [ ] `[look]` Every action is reachable with the keyboard alone, in a sensible order.
- [ ] `[look]` Focus is visible on every control in both themes, not just the browser default.
- [ ] `[look]` With reduced motion on, every state change still reads.
- [ ] `[look]` The app follows the system's light/dark choice by default, and the in-app setting overrides it.

## Feedback

- [ ] `[look]` Every action shows something within about 100 ms.
- [ ] `[look]` A busy button shows it, and a second press does nothing.
- [ ] `[look]` Long work shows partial results that stay usable while the rest arrives.
- [ ] `[look]` Loading is visual, with at most a word or two, never a sentence.
- [ ] `[look]` A failed source leaves the partial result on screen with a short warning.

## Show, don't tell

- [ ] `[look]` No caption or subtitle explaining what a view is for.
- [ ] `[look]` No helper sentence under an obvious input; no placeholder written as an instruction.
- [ ] `[look]` No header announcing results ("Here are…", "We found…").
- [ ] `[look]` An empty state is the empty screen plus the action that fills it.
- [ ] `[look]` No onboarding copy, tip box, section intro or "Here you can…".
- [ ] `[look]` No label repeating what an icon or a number already says.
- [ ] `[look]` Loading text is at most two words.
- [ ] `[look]` An error is one line: what happened, then what to do next.
- [ ] `[look]` Every hint line carries data or removes real ambiguity.

## Flat and calm

- [ ] `[lint]` No `linear-gradient(`, `radial-gradient(` or `conic-gradient(`.
- [ ] `[lint]` No `box-shadow` except `var(--shadow-over-image)`.
- [ ] `[lint]` No `border-left`/`border-right` colour strip on a card or row.
- [ ] `[look]` No narrow coloured `div` used as an edge strip.
- [ ] `[look]` Depth comes from 1 px rules and surface tones, not shadows or blur.
- [ ] `[look]` Menus, popovers and toasts have a rule and the raised surface.
- [ ] `[look]` A status shows with a dot, the icon's colour or the text, not an edge strip.

## Rules and whitespace

- [ ] `[look]` No card holding a single figure.
- [ ] `[look]` A lone figure sits inline: header row, table, beside a sparkline.
- [ ] `[look]` Every card is a unit of work with several related facts.

## Colour

- [ ] `[look]` One accent on screen, on the active or selected thing or the primary action.
- [ ] `[look]` `success` and `error` only for results and status; `warning` only for what needs doing.
- [ ] `[look]` Series colours are data fills, never text.
- [ ] `[look]` Selected text and selected rows use `selection`, not `accent`.
- [ ] `[lint]` No raw colour outside the token files.
- [ ] `[look]` Hover, pressed and disabled read as the same colour, not a second palette.
- [ ] `[look]` Accent is not on a heading, icon or border that is not the active thing.

## Type

- [ ] `[lint]` The only `font-family` is `var(--font-ui)`.
- [ ] `[lint]` Only weights 400 and 600 are used.
- [ ] `[lint]` At most six type sizes are in use.
- [ ] `[lint]` No font loaded from a CDN (`fonts.googleapis.com`, `fonts.bunny.net`, a remote `@font-face`).
- [ ] `[lint]` No banned family in `package.json` or CSS (`fonts.json`).
- [ ] `[look]` No second display face, no decorative monospace, no letter-spaced all-caps.

## Tokens

- [ ] `[lint]` No raw hex, px size, ms duration or `cubic-bezier()` outside the token files.
- [ ] `[look]` Spacing comes from one scale; no second set of spacing values or local one-off variable.
- [ ] `[look]` A missing value was added to the contract and to the app's design README.
- [ ] `[lint]` Every `var(--…)` used exists in the token contract.

## Numbers

- [ ] `[look]` Figures are tabular.
- [ ] `[look]` Numbers in a column are right-aligned.
- [ ] `[look]` One sign convention and one unit placement everywhere.
- [ ] `[look]` Formatting follows the app's locale, with consistent precision per column.

## Desktop

- [ ] `[look]` Editing and detail open in the right-hand panel.
- [ ] `[look]` No modal for routine work.
- [ ] `[look]` Main actions show their shortcuts on their buttons and in the menu.
- [ ] `[look]` No text selection outside inputs and tables.
- [ ] `[look]` The window does not rubber-band; only the content scrolls.

## Functional, but fun

- [ ] `[look]` Delight answers something the person just did.
- [ ] `[look]` Nothing loops while someone is reading.
- [ ] `[look]` No joke needs a caption.
- [ ] `[look]` Nothing waits for an animation before accepting the next action.

## Private by default

- [ ] `[lint]` No third-party request for fonts, icons, analytics or crash reporting.
- [ ] `[lint]` The User-Agent is `<app>/<version>`.
- [ ] `[look]` Fixtures and sample data are invented and neutral.
- [ ] `[lint]` No `.env`, data directory or personal export is in the repo.
- [ ] `[look]` No request carries personal data unless sending it is the feature.

## Motion

- [ ] `[look]` Motion answers a press, a change or an arrival; nothing moves on its own except a waiting screen's short animation.
- [ ] `[look]` The state changes first, and input is never blocked by an animation.
- [ ] `[look]` A press answers within 100 ms; most transitions are 150–250 ms; a panel about 200 ms; a big moment at most about 1 s.
- [ ] `[look]` Only `transform`, `opacity` and `clip-path` move; a row or a panel opening or closing may change its size, short.
- [ ] `[lint]` No `ease`, `ease-in-out` or raw `cubic-bezier()` in a component, except `ease-in-out` for a colour fade or a fill that must not overshoot; springs and curves are tokens.
- [ ] `[look]` Reduced motion follows the system, and the app setting overrides it either way.
- [ ] `[look]` The motion setting offers full and reduced, never off.
- [ ] `[look]` Reduced motion uses the regular strength and keeps the fades that carry feedback.
- [ ] `[look]` The trial page shows every idea at every strength and marks full and reduced.
- [ ] `[lint]` One table in code (for example `src/lib/motion/choices.ts`) picks the strength for full and for reduced motion.
- [ ] `[lint]` `docs/design/motion.md` lists every idea, its strengths and the full/reduced table, matching that code.
- [ ] `[look]` A theme change fades in OKLab over 400–800 ms, 150 ms under reduced motion, and not on first paint.
- [ ] `[look]` Big moments are rare and never block the next action.

## Design to code

- [ ] `[look]` `/design` shows every token and component from the real code.
- [ ] `[look]` `/design` was compared with the design file's system frame, in light and dark.
- [ ] `[look]` Every departure from a frame is written in the app's `docs/design/README.md`.
- [ ] `[look]` A new component appears on `/design`.
- [ ] `[look]` OpenPencil showed the typeface correctly (not the garbled Google Fonts subsets).
