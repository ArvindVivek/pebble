# Review: Knight School demo site

## What this area does

`public/demo-target/` is the small static "Knight School" chess-lessons site that Pebble's testers click through
(five HTML pages, one shared stylesheet, one tiny `app.js` for the booking form). The site deliberately carries
planted usability problems (faded hero button, missing class sizes, UTC-only times, "U1200" jargon, the name field
that looks empty after typing) so the demo run has real findings. The pages are plain static files; there is no
server code, no API calls and no user data stored.

> **Lead's note:** the keyboard changes below were reverted after this pass. The demo run was recorded
> against the site as it was, and a keyboard-only tester running into those div "buttons" is one of the rough
> edges the demo is meant to show. The tests were also removed, because files under `public/` are served
> to anyone who visits the site. This pass did confirm that every link and asset resolves, and that `app.js`
> has no injection surface.

## Fixed (then reverted, see the note above)

- `public/demo-target/book.html:44-51`, `book.html:70` — the eight time slots and the "Confirm free trial" control
  were `<span>`/`<div>` elements with click handlers only: not focusable, no button role, unusable from a keyboard.
  Added `role="button"` and `tabindex="0"` to each. `pages.test.ts` ("booking time slots are reachable and operable
  from the keyboard") checks every slot and the submit control carry both attributes; it failed before the fix.
- `public/demo-target/app.js:1-31` — the script only listened for `click`. It now also listens for `keydown` on
  slots and on the submit control, treating Enter and Space (including legacy "Spacebar") as activation and calling
  `preventDefault()` so Space doesn't scroll the page; other keys pass through untouched. The click and key paths
  share one small `select()` helper. `app.test.ts` proves Enter/Space select a slot and submit navigates, Tab/letter
  keys do nothing and are not swallowed, and the script still does nothing on pages without slots or a submit
  control. Those keyboard tests failed before the fix.
- `public/demo-target/app.js:2-8` — removed the `selected` variable and the `data-time` read that wrote to it; it
  was assigned on every slot click and never read anywhere (dead code). Existing click behaviour is unchanged and
  covered by `app.test.ts`.
- `public/demo-target/style.css:306-310` — added a visible `:focus` outline for `.slot` and `.submit-cta`, matching
  the existing input focus style, so keyboard users can see where they are. UI-only, no test.

## Tests added

- `public/demo-target/app.test.ts` — 6 tests for the booking script, run against a tiny fake DOM in Node: slot
  selection clears the others, submit navigates to `thanks.html`, keyboard activation of slots and submit, other
  keys ignored, and a no-op on pages without the form.
- `public/demo-target/pages.test.ts` — 11 tests over the five HTML pages: every relative `href`/`src` resolves to a
  file in the folder (catches broken links/assets), every `<label for>` matches an element `id`, and the booking
  slots/submit control keep their keyboard attributes.
- `public/demo-target/vitest.config.ts` — the root `vitest.config.ts` only includes `src/**/*.test.ts`, and I don't
  own it, so this small config next to the tests includes `public/demo-target/**/*.test.ts`. Run with
  `npx vitest run --config public/demo-target/vitest.config.ts public/demo-target/app.test.ts public/demo-target/pages.test.ts`.

## Checked and fine

- All links between the five pages, the stylesheet link and the `app.js` script tag point at files that exist
  (confirmed by `pages.test.ts`).
- `thanks.html`, `lessons.html`, `pricing.html` and `index.html` load no scripts, so there is nothing to error.
- `app.js` builds no HTML and reads no query parameters, so there is no injection surface; the booking form is
  static and posts nothing.
- Recorded demo findings target the hero CTA and `#name`; the elements I touched (`.slot`, `#submit-btn`) are not
  used as selectors in `fixtures/runs/demo/events.jsonl`, so the replay and the live "after" preview are unaffected.

## Left as is

- The planted usability problems (faded `.btn-cta`, missing class sizes, UTC-only slot times, "U1200" jargon, the
  booking form accepting anything and always saying details were emailed) are intentional; not touched.
- The booking form has no validation and doesn't send the chosen slot or name anywhere. That is part of the
  deliberately rough demo, so I only made the existing controls keyboard-operable and didn't add validation or
  change where the submit button goes.
- The `<label>Pick a time…</label>` isn't tied to a single control (it labels a group of slots). Converting it to a
  fieldset/legend would change the markup and CSS the demo relies on, so I left it.
- No `<meta name="viewport">` and a fixed 1200px `.page` width: the site is desktop-fixed on purpose. Adding a
  viewport tag without responsive CSS would trade a zoomed-out phone view for horizontal scrolling, so I left both
  alone.
- `public/demo-target/` is in the root eslint ignore list by design; eslint on these files reports only "file
  ignored" warnings (0 errors). I ran the new TS files with `--no-ignore` and they are clean.
