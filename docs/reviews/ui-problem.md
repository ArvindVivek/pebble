# Review: Problem screen and fix compare

## What this area does

The problem screen is step 4 of a run: a list of every problem, the before/after capture wipe (or a live, clickable copy of the demo page), the testers' quotes, the suggested fix, and the "same testers, second visit" retest results. `FixCompare` draws the wipe slider and annotations, `AnnotationLayer` draws boxes, taps and notes on a capture, and `LiveFrame` embeds the demo page with the fix script injected. The rest are small shared pieces: problem cards, verdict badges, tooltips, ticking numbers, skeletons, the fix-decoding hook and the UI prop types.

## Fixed

- `src/components/pebble/problem-screen.tsx:60` — the global ArrowLeft/ArrowRight handler ran even with Cmd/Ctrl/Alt held (Cmd+Left is browser Back on macOS) and on `<select>`, `contenteditable` regions and `role="tab"` controls. `arrowDirection` now ignores those, and the tab list handles its own arrow keys to switch between "What testers saw" and "Try the page yourself". Tested in `problem-screen.test.ts` ("ignores modifier combinations…", "leaves text fields, sliders, editable regions and tabs alone").
- `src/components/pebble/problem-screen.tsx:51` — an unknown `fix.kind` in an SSE event (payloads are cast to `RunEvent` without runtime validation) made `FIX_KIND[kind].icon`/`.label` throw. `fixKindMeta` falls back to the "Change" icon and label; the nav list and the sidebar both use it. Tested in `problem-screen.test.ts` ("falls back to a usable icon and label for an unknown kind").
- `src/components/pebble/problem-screen.tsx:117,228` — the 2-second "Copied" timeout was never cleared, so navigating away left a timer that called `setCopied` on an unmounted screen, and rapid clicks stacked timers. It is now tracked in a ref, cleared before reuse and on unmount. UI-only; verified by `tsc` and `eslint`.
- `src/components/pebble/problem-screen.tsx:121,142` — moving to another problem kept the previous problem's wipe position, so a new fix's auto-wipe could start and end at 50% and never animate. Position now resets to 1 when navigating by buttons or arrow keys. UI-only.
- `src/components/pebble/problem-screen.tsx:347,366,386` — the view tabs had no `aria-controls`/tab panel link. Tabs now point at `#problem-view` and the content region is labelled as the active tab's panel when the live view is available. UI-only.
- `src/components/pebble/FixCompare.tsx:16` — the slider's Home key jumped to 100% and End to 0%, opposite to the ARIA slider convention (Home = minimum, End = maximum) and to `aria-valuemin`/`aria-valuemax`. Swapped. Proved by `fix-compare.test.ts` ("Home goes to the minimum and End to the maximum").
- `src/components/pebble/FixCompare.tsx:25` — a zero-width frame (or NaN width) produced `NaN` from the pointer math and passed it to `onPositionChange`, breaking the clip path. `positionFromClientX` now returns `null` for a non-positive width and the drag handler skips the update. Tested in `fix-compare.test.ts` ("returns null for a frame with no width").
- `src/components/pebble/FixCompare.tsx:184` — dragging stayed `true` if the browser released pointer capture without a pointerup/cancel (for example on a touch interruption). Added `onLostPointerCapture`. UI-only.
- `src/components/pebble/ProblemCard.tsx:13` — a box annotation with zero width/height or a capture with zero dimensions gave `k = Infinity` or `NaN`, producing an invalid CSS transform on the card thumbnail. `cropTransform` now returns `null` for those inputs and the card shows the dashed placeholder instead. Tested in `problem-card.test.ts` ("returns null instead of NaN or Infinity for malformed sizes").
- `src/components/pebble/VerdictBadge.tsx:26,30` — unknown `outcome`/`verdict` strings from unvalidated events crashed the badge on `state.icon` or `v.className`. `outcomeMeta` and `verdictMeta` fall back to "Slowed" and "Not tested yet". Tested in `problem-card.test.ts` (the `outcomeMeta` and `verdictMeta` suites).
- `src/components/pebble/VerdictBadge.tsx:40` — the tester verdict pebble is icon-only with an `aria-hidden` icon and only a `title`, so screen readers got no name. Added `role="img"` and `aria-label={state.label}`. UI-only.
- `src/components/pebble/Tip.tsx:28` — the tooltip could not be dismissed with Escape (WCAG 1.4.13). The trigger now closes it on Escape. UI-only.
- `src/components/pebble/LiveFrame.tsx:33` — the `ResizeObserver` callback destructured `entries[0]` and would throw on an empty entry list. It now guards for a missing entry. UI-only.
- `src/components/pebble/use-decoded.ts:33` — when the `after` capture disappeared, the hook kept returning the last decoded capture, so a stale "after" image could still be shown. It now returns `undefined` when there is no capture. UI-only (hook needs a DOM renderer that this project does not set up in vitest).

## Tests added

- `src/components/pebble/problem-screen.test.ts` (new): `pathTo` shortest path, entry-only and unreachable cases, no-entry case; `fixKindMeta` known and unknown kinds; `arrowDirection` arrow mapping, modifiers, text fields, contenteditable, slider/tab roles.
- `src/components/pebble/fix-compare.test.ts` (new): `sliderKeyPosition` arrows, clamping, Home/End and non-slider keys; `positionFromClientX` mapping, rounding, clamping and zero-width frames.
- `src/components/pebble/problem-card.test.ts` (new): `cropTransform` scale/offset and malformed inputs; `outcomeMeta` and `verdictMeta` known and unknown values.

## Checked and fine

- `AnnotationLayer` clips the spotlight with a polygon derived from the active box, renders all event data as text or numeric SVG attributes (no `dangerouslySetInnerHTML`), and its note buttons are labelled. Boxes outside 0..1 simply clip.
- `LiveFrame` only ever receives a `/demo-target` path from the problem screen; the fix script is the shared `fixInitScript` output inserted into a same-origin iframe, and cross-origin access errors are caught. The iframe reload and mode changes are keyed by the parent.
- `FindingPin`, `TickNumber`, `Skeleton` and `types.ts` had no defects: pins have an accessible label that includes severity and count, `TickNumber` hides animated digits from assistive tech and exposes the value via `aria-label`, and `Skeleton` is decorative.
- `problem-screen.tsx` `stillComing` logic correctly distinguishes a problem that has not arrived yet from one that does not exist, and the auto-split timer for `applying` is cleaned up on change.
- The copy-fix text is built from plain fields and never injected as HTML; the clipboard failure is caught and logged.

## Left as is

- `FixCompare` auto-wipe only plays once per mounted compare (`wiped` ref). The component is keyed by finding id, and a finding's `after` capture is not replaced in practice, so a second wipe for the same finding is not needed.
- `useDecodedCapture` keeps the previous `shown` capture briefly if the `after` prop goes from defined to undefined and then to a new capture again; the only caller remounts per finding, so the stale flash cannot happen today and avoiding it would need state updates inside an effect.
- The view tabs keep both tabs in the tab order rather than a roving tabindex; adding roving focus would change keyboard behavior beyond the fix, and both tabs remain reachable.
- `AnnotationLayer` note selection button renders only when the annotation has a `testerId`; all current note annotations carry one, and changing it would alter what `onSelect` receives.

## Checks run

- `npx tsc --noEmit` — clean.
- `npx eslint` on all owned files plus the three new test files — clean.
- `npx vitest run src/components/pebble/problem-screen.test.ts src/components/pebble/fix-compare.test.ts src/components/pebble/problem-card.test.ts` — 3 files passed, 18 tests passed, 0 skipped.
