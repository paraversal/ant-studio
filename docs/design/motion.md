# Motion

The rules, tokens and method are in `docs/design/principles/MOTION.md`. This file records
what this app chose; `app/src/lib/motion/choices.ts` is the source. The trial page is at
`/design/motion` (`bun run dev:browser`).

## Ideas

| Code | Key | Idea | Strengths | Full | Reduced |
| --- | --- | --- | --- | --- | --- |
| A1 | `page` | Switching pages | regular, playful | regular | regular |
| A2 | `panel` | Panels | regular, playful, skip | regular | skip |
| A3 | `press` | Pressing buttons | regular, playful | playful | regular |
| A4 | `segmented` | Segmented controls | regular, playful | playful | regular |
| A5 | `number` | Changing numbers | regular, playful | playful | regular |
| A6 | `fieldError` | Errors in fields | regular, playful | playful | regular |
| A7 | `toast` | A message arriving | regular, playful | regular | regular |
| B1 | `rowIn` | A new row | regular, playful | regular | regular |
| B2 | `rowOut` | Deleting a row | regular, playful | regular | regular |
| B3 | `filter` | Filters and search | regular, playful | regular | regular |
| E1 | `big` | The big moment (node reaching a `done` tone: 480 ms check stamp in `NodePanel`) | regular, playful, big | big | regular |

Reduced motion skips the panel slide-in (`skip`) and the done stamp in `NodePanel`;
everything else falls back to a short `regular` transition. The stamp is a state
confirmation, not decoration, and the status text changes even when the stamp is skipped.
