# Review: Run and map screens

## What this area does

The run screen shows casting, the live grid of tester cards (frames, pointers, thoughts), the wave counters, the stop control and the finished shelf. When the run ends it hands off to the map screen: a cast rail, the SVG-edge map of visited screens with numbered problem pins, the mobile lanes fallback, and the problems strip. It also holds the shared pebble avatar geometry (`pebble-shape.ts`, `PebbleAvatar.tsx`, `situations.tsx`) and the pure map layout (`map-layout.ts`).

## Fixed

- `src/components/pebble/map-layout.ts:66` — `layoutMap` chose the node width without counting the `MARGIN` on both sides, so at boundary widths the stage picked a width that made `layout.width` wider than `stageWidth` and caused a horizontal scroll. The fit check now includes `2 * MARGIN`. Proved by "picks a node width that fits the stage including the side margins" in `map-layout.test.ts` (failed with 208 before the fix, passes with 176).
- `src/components/pebble/run-screen.tsx:152` — the grid always rendered `testers[0..7]`, so a run with `maxTesters` above 8 (the API allows up to 40) never showed the testers from later waves. The grid now renders the newest 8 testers. UI-only; no DOM test environment here, so verified by `tsc` and `eslint`.
- `src/components/pebble/run-screen.tsx:165-183` — the shelf timers for finished testers were never cleared on unmount, so navigating away left callbacks that called `setShelf` on an unmounted screen. Timers are now tracked in a ref and cleared on unmount. UI-only.
- `src/components/pebble/run-screen.tsx:79` and `src/components/pebble/TesterCard.tsx:61` — the `Tip` triggers for casting checks and situation icons contained only an `aria-hidden` icon, so the buttons had no accessible name. Each now carries an `sr-only` label. UI-only.
- `src/components/pebble/TesterCard.tsx:35` — `StepDots` announced "Step 0 of 0" for queued testers before any frame arrived; it now says "Not started" when `maxSteps` is 0. UI-only.
- `src/components/pebble/RunHeader.tsx:79` — the "Reconnecting" badge was not announced as a status change; it now has `role="status"`. UI-only.
- `src/components/pebble/PebbleAvatar.tsx:28,40-41`, `src/components/pebble/TesterCard.tsx:55-56`, `src/components/pebble/MapStage.tsx:79-83` — an unknown or missing situation/status in an event payload (the SSE JSON is cast to `RunEvent` without runtime validation) crashed the avatar, situation icons, card status or map highlight. Each lookup now falls back safely. UI-only.
- `src/components/pebble/map-screen.tsx:38` — in the mobile lanes view, a tester who never walked an edge (for example, stuck on the entry screen) produced an empty row because screens were collected only from edges. The row now falls back to the tester's last `screenId`. UI-only.
- `src/components/pebble/map-screen.tsx:129` — the cast rail never passed `highlighted`, so hovering or focusing a tester highlighted the map trail but left the row itself unchanged. It now passes `highlighted={highlight === t.id}`. UI-only.
- `src/components/pebble/ScreenNode.tsx:68` — at 96px (mobile lanes and the fix step strip) the screen title footer is not rendered and the thumbnail had `alt=""`, leaving the node with no text alternative. The thumbnail now uses the screen title as alt text at that width. UI-only.

## Tests added

- `src/components/pebble/pebble-shape.test.ts` (new): `hashSeed` determinism/range, `makeRng` stable sequence in `[0, 1)`, `makeStone` closed 7-segment path and transform, `mixHex` mixing toward white/black, `makeSpeckles` count and ranges.
- `src/components/pebble/map-layout.test.ts` (extended): the margin-aware width fit, folding the least-visited screens past `MAX_NODES`, empty input, `nodeHeight`, and `edgePath` endpoints/curve.

## Checked and fine

- `pebble-shape.ts` geometry is deterministic per seed and stays inside the 100x100 box; `mixHex` inputs from `SITUATIONS` are always valid 6-digit hex with amounts between -1 and 1.
- `WaveCounter` wave pips and the 3-second wave note timer (timers are cleaned up on change/unmount); `RunScreen` elapsed interval and done-hold timers are also cleaned up.
- `MapStage` cleans up its ghost timer and `ResizeObserver`; edges without both endpoints are skipped; the folded "+N more" node is positioned below the grid.
- `RunHeader` `formatElapsed` clamps negatives and pads correctly; host parsing falls back to the raw URL.
- `MapScreen` problem opening routes by `finding.index`; `fixedFindingIds` only includes settled verdicts (see below).
- No injection or unsafe HTML in these components; all values from run events render as text or numeric styles.
- `situations.tsx` covers all 8 `SituationId` values with tints matching `globals.css`.

## Left as is

- `map-screen.tsx:89-91` treats a `worse` verdict as a green "fixed" pin. The current engine's `decideVerdict` only emits `helped` or `no-difference`, and the `MapStageProps` comment says pins turn green once a retest verdict lands, so I did not change it.
- `map-layout.ts` folding uses a stable sort on visit count, so with equal visits the earliest first-visit screens are folded first. The docstring does not specify a tie-break and no current run has more than 12 screens, so I left it.
- `MapStage` trail highlighting checks edges only, so a highlighted tester with no walked edges dims every screen. Fixing it needs `screenId` on the `Tester` contract type (`types.ts` is not owned), so I left it; the lanes view got the fallback above.
- `TesterCard.tsx:205` uses the same hex values as `--color-stuck` / `--color-slowed` inline on the annotation pill. They match the tokens today; switching to `var()` would be cosmetic, not a fix.
- `RunScreen` keeps `showMap`/`shelf` state if `runId` changes without remounting; today navigation between runs always goes through `/` and remounts the screen, so I did not add reset logic.

## Checks run

- `npx tsc --noEmit` — clean.
- `npx eslint` on all owned files plus `pebble-shape.test.ts` and `map-layout.test.ts` — clean.
- `npx vitest run src/components/pebble/map-layout.test.ts src/components/pebble/pebble-shape.test.ts` — 2 files passed, 12 tests passed, 0 skipped.
