<!-- kit:principles@1.0.0 — library file, do not edit. Update with: kit update principles -->
# Motion principles

Binding for every app and every component kit makes. Motion here means anything that
moves, fades, grows or draws itself — including a number rolling to a new value.

Every app numbers its motion ideas by area (A1, A2, B1 …), gives each idea its strengths,
and records the choice in its own `docs/design/motion.md`. A choice takes a few words:
"A1 playful, skip D2".

## The rules

### 1. Motion answers something

A press, a change, an arrival. It is the visible half of an action that already happened.
Nothing loops while someone is reading numbers; the only things that move on their own
are a waiting screen's short, settling animation and it stops after a few seconds.

**Rules out:** ambient decoration, background loops, a bounce that repeats until the
person looks away, motion on a screen nobody touched.

### 2. Never in the way

The state changes first; the animation only shows it. Nothing waits for an animation
before it accepts the next click or key. Deleting a row changes the plan at once; the row
leaving is a picture, not a gate.

**Rules out:** a disabled button whose animation has not finished; input queued behind a
transition; a delay before a form submits; an effect that has to finish before a panel
opens.

### 3. Fast things are small, big things are rare

Most motion is small and quick. Big moments are reserved for the few things worth
remembering: closing an event, the last open item, everything bought.

| Moment | Budget |
| --- | --- |
| A press answers | within 100 ms |
| Most transitions (fade, small arrival, row) | 150–250 ms |
| A panel takes its room | about 200 ms |
| A big moment | at most about 1 s |

**Rules out:** a 500 ms fade on a hover; every save throwing confetti; a page transition
long enough to feel like a wait; a big moment that blocks the next action.

### 4. Only cheap properties move

Animate `transform`, `opacity` and `clip-path`. The browser can composite those without
laying out the page again. Two exceptions, both short: a row that opens or collapses, and
the room a panel takes, because both have to move what is beside them. A theme change is a
third: it fades colours (below), not layout.

**Rules out:** animating `width`, `height`, `top`, `left`, `margin`, `padding` or
`font-size`; `filter: blur()` for a glow; a layout that reflows on every frame.

### 5. Springs, not ease-in-out

Things that move overshoot a little and settle. The curves are tokens, written once, so
every app moves the same way. Ease-in-out is allowed only for a colour fade or something
that must not overshoot (a progress fill under reduced motion, for example).

**Rules out:** `ease`, `ease-in-out` and hand-written `cubic-bezier()` in a component;
linear motion for a panel or a pill; a different spring on every component.

### 6. Reduced motion follows the system, and a setting overrides it

The app follows `prefers-reduced-motion`. Settings → Display offers **Reduced motion**,
which overrides the system either way. There is no "off": the choice is full or reduced.
Reduced uses the **regular** strength of every idea, so nothing travels far, overshoots,
shakes, stamps or throws confetti. Fades stay for the moments that need them — a theme
change, a panel appearing — because a fade is not movement and removing it loses feedback.

**Rules out:** a reduced mode with no feedback at all; a setting that only applies after a
reload; a "calm" mode that still bounces; treating the system preference as a suggestion.

### 7. The design rules still hold

No gradients for glow, no fingernails, no captions that explain a joke, one typeface. A
motion idea that needs a caption to be understood is cut.

## Tokens

Every duration and curve is a token. An app may add a token, never a raw value.

| Token | Value | For |
| --- | --- | --- |
| `--motion-instant` | 90 ms | Presses, small state changes |
| `--motion-quick` | 160 ms | Fades, small arrivals |
| `--motion-normal` | 240 ms | Panels, rows, pages |
| `--motion-slow` | 480 ms | Bars, stamps, the big moments |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Things arriving |
| `--ease-in` | `cubic-bezier(0.5, 0, 0.8, 0.3)` | Things leaving |
| `--spring-soft` | a `linear()` curve with a small overshoot | Pills, panels, receipts |
| `--spring-bouncy` | a `linear()` curve with a bigger overshoot | Presses, checks, stamps |

Springs are CSS `linear()` easings that imitate a spring. The exact stops live in the
token contract, not in a component:

```css
--spring-soft: linear(0, 0.22 6%, 0.64 14%, 0.93 22%, 1.04 32%, 1.05 40%, 1.01 55%, 1 70%, 1);
--spring-bouncy: linear(0, 0.26 5%, 0.82 12%, 1.14 20%, 1.18 26%, 0.96 38%, 1.04 50%, 0.99 62%, 1.01 75%, 1);
```

## The method

1. **Number the ideas by area.** A for the frame, B for the main list, C for people and
   payouts, D for overview and counts, E for the big moments, F for files and the start
   screen — whatever the app's areas are. The ids are stable, so a decision can be
   revisited in one line.
2. **Give each idea its strengths.** `regular` (it moves, it feels good, nobody would call
   it a feature), `playful` (someone smiles; it answers something a person just did) and
   `big` (someone shows it to the person next to them; only for the rare moments). A dash
   means the strength does not make sense there.
3. **Keep one table in code.** Something like `src/lib/motion/choices.ts` says which
   strength each idea plays with full motion and which with reduced motion. Changing one
   line changes the app. Nothing is deleted when a choice changes.
4. **Build a trial page.** `/design/motion` shows every idea at every strength, from the
   same code the app uses, with a replay for one and for all, and marks which is used
   with full and which with reduced motion. Choose on the page at real size, not on paper.
5. **Record the choice.** The app's `docs/design/motion.md` lists the ideas, their
   strengths, and the full/reduced table. A later change is a line in the table.

Reduced motion uses `regular` everywhere. If an idea has no `regular` strength, it gets a
fade; it never simply disappears with no feedback.

## Theme changes fade

When the colours change while the app runs — a pick in the app, a reload after the theme
command, an OS light/dark flip — glide from the old colours to the new ones instead of
cutting over:

- interpolate in OKLab or OKLCH, with `--ease-out`, over 400–800 ms;
- 150 ms under reduced motion; a colour change is not movement, so it keeps a short fade;
- a change during a fade starts from the colours on screen, not from the old theme;
- no fade for the first theme applied at startup.

Only where the platform redraws per frame (web, SwiftUI/AppKit, a TUI with its own render
loop). Where it does not, a hard switch is fine.

## Implementing it

Plain CSS first. Svelte's own `transition:`, `animate:flip` and `Spring`/`Tween` for lists
and numbers. The browser's View Transitions for moving one thing from one screen to the
next. A small canvas helper for confetti and sparks, on a canvas that exists only while
they fall. No animation library: it would be the heaviest thing in the app and the app
must stay small and offline.

## What an app's `docs/design/motion.md` contains

1. The rules above, or a link to this file if the app ships it as
   `docs/design/principles/`.
2. The token table with the app's values (normally this file's).
3. The ideas, numbered by area, each with its strengths and what it answers.
4. The full/reduced choice table, matching `choices.ts`.
5. A line on where the trial page is and how to run it.
6. Any app-specific note: a surface that must not move, a device that is slow, a choice
   that was tried and reverted, with why.
