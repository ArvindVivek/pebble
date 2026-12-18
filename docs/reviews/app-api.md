# Review: Pages and API routes

## What this area does

The app routes cover the paste-a-link home screen, the run and problem pages that mount the UI, and the small JSON/SSE API that starts a run, streams its event log, applies a fix, stops a run, serves captures, and replays the recorded demo. The root layout and `globals.css` hold the shared metadata, design tokens and utility classes.

## Fixed

- `src/app/page.tsx:13` — `parseUrl` treated any `word:` prefix as a scheme, so a host with a port (`example.com:8080`, `localhost:3000`) failed to parse and the Test it button stayed disabled. It now requires `://`, matching the server guard. `src/app/page.test.ts` proves bare hosts, host:port and explicit http/https all parse, and empty/nonsense input returns null.
- `src/app/page.tsx:115,132,154` — accessibility: the error alert had no id and the URL input no `aria-describedby`, and the situation grid had an `aria-label` on a plain `div` (ignored without a role). Added the link and `role="group"`. UI-only, no test.
- `src/app/globals.css:83` — `.clamp-3` was used by the problem title (`problem-screen.tsx:466`) but never defined, so long titles grew their box. Added the missing rule alongside `.clamp-1`/`.clamp-2`. UI-only, no test.
- `src/app/run/[id]/problem/[n]/page.tsx:8` — `parseInt("1abc")` returned 1 and showed a different problem; the segment is now digits-only, otherwise NaN (the existing "not in this run" screen). UI-only, no test.
- `src/app/api/runs/route.ts:20` — an empty `PEBBLE_RUNS_PER_HOUR=""` became `Number("") === 0` and blocked every hosted run; blank now falls back to 20. `src/app/api/runs/route.test.ts` covers unset, blank, zero, a number and nonsense.
- `src/app/api/runs/[id]/events/route.ts:40-94` — cancelling the live SSE stream left the 15s heartbeat interval and the store subscription running. `cancel()` now clears both, and `finish()` removes the abort listener. The route test cancels the reader and asserts unsubscribe and `clearInterval` are called. Also added: bad run ids are refused (404), an already-aborted request finishes cleanly, a local run with no live process ends instead of heartbeating forever (route test proves `event: end` is sent), the poll stream honours cancellation before querying again, and the demo stream aborts its pacing on cancel.
- `src/app/api/runs/[id]/fix/route.ts:11-40` — three defects: a bad run id reached the store; a second fix while one was running returned `{ ok: true }` even though nothing started (client waited forever); and clearing `handle.active` when a fix ended could mark a still-running run inactive. Now ids are validated, a busy fix returns 409 with an explanation, and `active` is restored based on whether the run itself is still live. The route tests cover all three plus unknown run/problem.
- `src/app/api/runs/[id]/stop/route.ts:6-13` — on the Postgres store `requestStop` returns true for any id, so stopping an unknown run answered ok. The route now checks `loadRun` first (and validates the id). Route tests cover missing run (404), existing run (200) and bad id.
- `src/app/api/runs/[id]/captures/[file]/route.ts:7-12` — the file name was checked but the run id was not, leaving `id` as an unchecked path segment in `path.join`. Both now match `/^[a-z0-9-]+$/` (and `file` its `.png` pattern). Route tests prove valid captures serve as `image/png` and traversal-style ids/files return 404 before `readCapture` is called.

## Tests added

- `src/app/page.test.ts` — 4 tests for `parseUrl`.
- `src/app/api/runs/route.test.ts` — 6 tests for `runsPerHour` and POST body/URL validation.
- `src/app/api/runs/[id]/routes.test.ts` — 12 tests for captures, fix, stop and events route guards and cleanup.

Total: 3 new files, 22 tests, all passing.

## Checked and fine

- `src/app/layout.tsx` — `lang="en"`, metadata and font variables are correct; Next supplies the default viewport.
- `src/app/run/[id]/page.tsx` — thin client wrapper; `use(params)` and pass-through are correct.
- `src/app/api/demo/route.ts` — `force-static` matches the comment that the fixture is baked in at build; 404 when no recording exists.
- Events replay ordering in the live stream is safe: replay and `subscribe` happen synchronously with no await between them.
- Capture `cache-control: immutable` is safe because capture names are content-stable per run.
- Contrast tokens in `globals.css` (fg-3 on canvas, status colours, on-fill) are comfortably above 4.5:1, and `:focus-visible` has a visible accent ring.

## Left as is

- The hosted rate-limit check in `POST /api/runs` is check-then-create, not atomic, so two simultaneous requests could slightly exceed the hourly cap. Fixing that needs a store-level lock or counter, outside this area.
- The poll stream's 150s idle timeout and the demo stream's pacing are covered by existing replay tests; only their cancel hooks were added here.
- `src/lib/use-run.ts` (not owned) only clears `fixPending` on the reconnect event-stream path, not on the main `onmessage` path. Worth a look in the hooks review; left untouched here.
- `eslint` reports `globals.css` as ignored because the project's ESLint config has no CSS rule set (a warning, not an error).
