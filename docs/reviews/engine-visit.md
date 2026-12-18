# Review: The tester engine: runs, visits, browser, casting, guard

## What this area does
This is the engine behind a Pebble run: the guard vets the start URL, casting opens the page for five free checks and asks the model for a wave of four testers, and each tester visits the live site in its own Chromium context for up to 12 steps. The conductor (`run.ts`) runs waves, estimates hidden problems with Chao1, and decides when to stop.

## Fixed
- `src/engine/guard.ts:23-50` — Public hostnames starting with `fc`, `fd` or `fe80` (for example `fdic.gov`) were rejected as "private" because the IPv6 prefix check ran on every string. The check now only treats values containing `:` as IPv6. Proved by the new guard test "does not mistake public domains starting with fc or fd for private IPv6".
- `src/engine/guard.ts:23-44` — IPv6 private ranges were incomplete: IPv4-mapped loopback/private addresses (`[::ffff:127.0.0.1]`, `[::ffff:10.0.0.1]`), the unspecified address `[::]`, the full `fe80::/10` link-local range and multicast were accepted, an SSRF bypass. Added a proper IPv6 check. Proved by "refuses IPv6 loopback, unspecified, link-local and IPv4-mapped private addresses".
- `src/engine/guard.ts:56-68` — `localhost.` with a trailing dot slipped past the localhost check, and `/demo-targeting` matched the `/demo-target` prefix. Hostnames now have trailing dots stripped and the path must be `/demo-target` or start with `/demo-target/`. Proved by "refuses localhost written with a trailing dot" and "does not accept a path that merely starts with the demo-target prefix".
- `src/engine/guard.ts:104-116` — A DNS lookup that timed out failed open (the URL was allowed). It now fails closed with a calm message, and the timeout timer is cleared so it does not leak. Proved by "fails closed when the DNS lookup times out" (fake timers, mocked DNS).
- `src/engine/tester.ts:316` — Quiet retest visits still emitted `usage` events into the run log, contrary to their "no run events" contract. Now guarded by `if (!quiet)`. Proved by `visit.test.ts`, which asserts the handle's event list stays empty during a quiet visit.
- `src/engine/tester.ts:418-422` — Quiet retest visits overwrote `handle.testerOutcomes`, so a later fix retest read the retest outcome as the "before" outcome. The outcome map is now only updated when not quiet. Proved by the same `visit.test.ts` test (original "stuck" stays "stuck" after a through retest).
- `src/engine/casting.ts:118-121` — Disabled buttons/inputs were reported as "unreachable with Tab", flagging every page with a disabled control as having keyboard gaps. Disabled controls are now skipped. Test added in `casting.test.ts` (browser-backed; skipped here because Chromium is not installed).
- `src/engine/browser.ts:79-104` — `newPage` leaked a `BrowserContext` if `context.newPage()` or the slow-network CDP setup failed. The setup is now wrapped in try/catch that closes the context before rethrowing.

## Tests added
- `src/engine/guard.test.ts`: mocked `node:dns/promises`; added 6 tests (public fc/fd domains, IPv6 private forms, DNS rebinding, trailing-dot localhost, DNS timeout, demo-target path boundary).
- `src/engine/tester.test.ts`: added 6 tests for `systemPrompt`, `seedFor` and `StepAnswerSchema` validation.
- `src/engine/run.test.ts`: added 3 tests for `computeStats` and `clampMaxTesters` edge inputs (NaN, decimals).
- `src/engine/visit.test.ts` (new): 1 test for quiet retest visits using a mocked browser/marks/model (no Chromium needed).
- `src/engine/casting.test.ts` (new): 1 browser-backed test for disabled controls; skipped in this environment because Playwright's Chromium executable is missing.

## Checked and fine
- `chao1`, `stopReason`, `clampMaxTesters`, `computeStats` and the wave loop's stop order match their comments and existing tests.
- `decideOutcome`, `whatHappened`, `isBrowserCrash`, action summaries and repeat/surprise counters behave as documented.
- `runVisit`'s finally block always closes the context; the stop watcher interval is cleared in `finally`.
- `runCastingChecks` closes both desktop and phone contexts in `finally`, and the desktop `about:blank` check turns a failed open into `OpenError`.
- `getBrowser` resets its cached promise on disconnect and on launch failure.

## Left as is
- DNS rebinding and HTTP redirects to private addresses are not blocked: the guard only checks the start URL and its first resolution, while the browser resolves again. Fixing this needs request interception in `browser.ts`, which is a larger behavior change than this pass.
- In `tester.ts`, a `type` action always presses Enter even after a failed fill or on a textarea; it is harmless for the fake model and changing it alters tester behavior, so it was left alone.
- Casting's contrast/word checks are heuristics (no alpha compositing, background images ignored); they intentionally flag candidates for testers rather than being exact measurements.
- Browser tests in `fake-run.test.ts` etc. were not run as part of this pass (out of scope); only owned test files were run.
