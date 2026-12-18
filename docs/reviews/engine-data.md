# Review: The data engine: store, model calls, findings, marks, replay

## What this area does
This is Pebble's data layer: the run registry and event log (file store locally, Postgres when hosted), the single door to the Fireworks model with retries, JSON repair and usage counters, the deterministic fake model, findings merging, set-of-marks collection, the word cover, demo replay, the fix apply/retest flow, and the two CLI scripts that pull and record a demo.

## Fixed
- `src/engine/findings.ts:159-161` — A reword fix that started out untestable because no quote contained its target phrase stayed untestable forever, even after a later tester's quote supplied that phrase. `fix.testable` is now recomputed after every merge. Proved by the new test "a reword fix becomes testable when a later quote supplies the target phrase" in `findings.test.ts`.
- `src/engine/model.ts:166-168` — `trimToFit` returned `null` (giving up on the whole reply) when an issue pointed at an array item that an earlier array-length trim in the same pass had already dropped. It now skips such issues and keeps repairing the rest. Proved by "ignores item issues for entries an earlier array trim already dropped" in `model.test.ts`.
- `src/engine/store.ts:224-245` — If `capture()` or `pageTitle()` threw for a new screen, the screen stayed claimed in `seenScreens` with no entry in `screens`, so no later tester could ever emit it. The claim is now released on failure. Proved by "releases the screen claim when capturing fails so a later tester can retry" in `store-notes.test.ts` (mocked browser capture).
- `src/engine/marks.ts:273-279` — `collectMarks` removed the numbered overlay only after a successful screenshot, so a timed-out screenshot left the numbered tags on the page. The removal now runs in `finally`. Proved by "takes the numbered overlay off the page when the screenshot fails" in `marks.test.ts` (runs without Chromium).
- `src/engine/marks.test.ts:8,29,35,64`, `src/engine/fix-script.test.ts:9,41,57,63`, `src/engine/fake-run.test.ts:35,43,69,73` — These browser-backed test files failed at setup when Playwright's Chromium was not installed instead of skipping like `casting.test.ts`. They now use the same `hasChromium` guard and `describe.skipIf`.

## Tests added
- `src/engine/store-notes.test.ts` (new): 2 tests for `noteScreen` — claim release after a failed capture, and shared-screen emission, edge recording and depth relaxation on a shorter path.
- `src/engine/fake-model.test.ts` (new): 6 tests for the fake model's deterministic tester step, empty-page fallback, casting waves (including wave-2 problem reasons) and unknown schema fallback.
- Added 1 test each to `findings.test.ts`, `model.test.ts`, `replay.test.ts` (aborted stream sends no events) and `marks.test.ts` (overlay cleanup).

## Checked and fine
- `pg-store.ts`: all queries are parameterized through Neon's tagged template; schema creation is idempotent and resets on failure; event reads are ordered and captures round-trip as bytea/base64.
- `store.ts`: `logEnded`/`isEnded` balance `fix.applying` against `fix.verdict`/`fix.failed`; `rebuildHandle` replays events and meta correctly (screen depth, edges, findings, fix-running); `readCapture` checks the demo fixture, in-memory cache, Postgres and disk in the right order; `screenIdOf` ignores query/hash.
- `model.ts`: retry backoff, single re-ask, fence/thinking-block stripping, `trimAtWord` whole-word cuts, usage counters and the fake-model bypass all match their comments; the API key is never logged.
- `common-words.ts`: stemming handles plurals, -ing, -ed and contractions as tested; duplicates in the list are harmless.
- `replay.ts`: the heartbeat interval is always cleared on abort or completion; no signal listeners are leaked.
- `fix.ts`: `decideVerdict` ordering (worse wins, then cleared majority), preview context closing in `finally`, and quiet retest outcome handling are correct.
- `record-demo.ts` / `pull-run.ts`: capture URL rewriting and copying logic are sound for normal run ids.

## Left as is
- `pull-run.ts` and `record-demo.ts` trust their CLI `runId` argument when building paths. They are local developer scripts run by hand, not reachable over HTTP, so I did not add validation.
- `readCapture`/`capturePath` do not re-validate `runId`/`name` themselves; the captures API route already enforces `[a-z0-9-]+` patterns, and changing store signatures or adding duplicate checks was not needed.
- `record-demo.ts` does not clear old files in `fixtures/runs/demo/captures/`, and does not touch `fixes.jsonl` (which is curated separately). Both are harmless for the current demo and changing them would alter fixture workflow.
- Browser-backed suites in `marks.test.ts`, `fix-script.test.ts` and `fake-run.test.ts` could not run here because Playwright's Chromium is not installed; they now skip cleanly and are reported as skipped.
