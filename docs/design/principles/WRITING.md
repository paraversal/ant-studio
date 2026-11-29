<!-- kit:principles@1.0.0 — library file, do not edit. Update with: kit update principles -->
# Writing

What words on screen and in docs do. Short: if a sentence can be cut, cut it.

## On screen

- **Sentence case.** "New event", not "New Event". No title case in buttons, labels or
  headings.
- **Buttons say what they do.** "Save", "Import sheet", "Delete person". Never "OK",
  "Submit", "Continue" or "Yes".
- **An error says what happened and what to do next, in one line.** "The file could not
  be read. Choose another." Not a paragraph about permissions.
- **No exclamation marks, no emoji, no "Tip:", no "Here you can…".**
- **Empty states are the screen with nothing in it, plus the action that fills it.** No
  "Nothing here yet — start by adding your first item!".
- **Text is for names, numbers and the few decisions that need words.** A caption that
  explains a view is removed, and so is a helper line under an input whose purpose is
  obvious.
- **A hint line carries data or removes real ambiguity.** `= 1.234,50 €` under an amount;
  the allowed counts of a product. Not "Enter the amount here".
- **Placeholders are examples, not instructions.** `0,00`, not "Type an amount".
- **Loading says a word or two at most.** "Places", "Routing". Never a sentence.
- **Labels name the thing; they don't repeat an icon or a number.** `4.2 km` needs no
  "Distance:".
- **Same word for the same thing everywhere.** If it is a "panel" in the docs, it is not a
  "drawer" in the interface.

## Docs

- **Plain words, short sentences.** Say "the file is read once", not "the file is
  ingested". Say what a thing does and why it is there.
- **Every choice says what it does, why it is there, and what to fall back to if it causes
  trouble.** A row is enough: "SQLite: one file, no service; fallback: JSON files."
- **Tables when there are more than three of a thing.** A table of choices beats a
  paragraph with semicolons.
- **Decisions go in `docs/DECISIONS.md` with their reason.** A plan or a README links to
  them; it does not restate them in different words. A row is enough: "D5 | Token names
  are the theme roles | … | plan, 2026-11-28".
- **No marketing words.** "Fast", "simple" and "delightful" are claims; a measurement or a
  description is evidence.
- **Write paths as `~/…` or `../<repo>`.** Never an absolute home folder.
