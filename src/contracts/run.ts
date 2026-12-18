/**
 * FROZEN CONTRACT. The engine (src/engine, src/app/api) and the UI (src/components, src/app/run)
 * both build against this file. Builders never change it; a needed change is reported instead.
 *
 * A run is an append-only log of RunEvents. The server writes every event to
 * .data/runs/<runId>/events.jsonl (Postgres when hosted) and streams the same events over SSE. The UI rebuilds all of
 * its state with reduceRun(events), so a live run, a reload and a recorded replay look identical.
 */

export type SituationId =
  | "phone" | "hurry" | "new" | "zoomed" | "slow" | "keyboard" | "sunlight" | "knows";
export type Outcome = "stuck" | "slowed" | "through";
export type TesterStatus = "queued" | "running" | Outcome | "left"; // left: browser failed, not counted
export type FixKind = "remove" | "reword" | "stand-out" | "change" | "add" | "ask";
/** Only these kinds are applied to a copy of the page and retested. */
export const TESTABLE_FIX_KINDS: readonly FixKind[] = ["remove", "reword", "stand-out", "add", "change"];
export type Verdict = "helped" | "no-difference" | "worse" | "untested";

/** Fractions (0 to 1) of the capture's width and height. */
export interface Rect { x: number; y: number; w: number; h: number }

/** A screenshot. src is a URL the browser can load (served by GET /api/runs/[id]/captures/[file]). */
export interface Capture {
  src: string; src2x: string; width: number; height: number; device: "desktop" | "phone";
}

export interface Tester {
  id: string;
  seed: string;                      // draws the pebble avatar
  role: string;                      // 1 line, e.g. "Parent"
  goal: string;                      // 2 lines max, written for this app
  situations: [SituationId] | [SituationId, SituationId];
  wave: number;                      // 1-based
  castReason: string;                // cites a casting check or a screen, e.g. "This page has no phone layout"
}

export interface Screen { id: string; title: string; path: string; capture: Capture; depth: number }
export interface Edge { from: string; to: string; testerIds: string[] }

export interface Annotation {
  id: string; kind: "box" | "tap" | "note"; rect: Rect;
  index?: number; text?: string; testerId?: string;
}

export interface Finding {
  id: string; index: number;         // index is 1-based, the pin number
  title: string;                     // about 5 words
  screenId: string; severity: "stuck" | "slowed";
  testerIds: string[];
  annotations: Annotation[];
  quotes: { testerId: string; text: string }[];
  /** CSS selector of the element the finding is about, when known. Used to apply a fix. */
  selector?: string;
  /**
   * The frame the first reporter saw, which the annotations are drawn against
   * (the screen's own capture is the unscrolled first visit). The fix preview
   * reopens the page with the same situations and scroll so Before and After line up.
   */
  view?: { capture: Capture; scrollY: number; situations: SituationId[] };
  fix: { kind: FixKind; text: string; testable: boolean; replacementText?: string };
}

export interface CastingCheck {
  id: "phone-layout" | "unexplained-words" | "page-weight" | "tab-reach" | "contrast";
  label: string;                     // short chip text, e.g. "No phone layout"
  flagged: boolean;                  // true when the check found something worth casting for
  evidence: string;                  // one line, e.g. "No viewport meta tag; page is 1280px wide at 390px"
}

export interface RunStats {
  testers: number; screens: number; problems: number; through: number; slowed: number; stuck: number;
}

/** Run health: model calls so far, for the optional health line. */
export interface UsageSnapshot {
  calls: number; failedCalls: number; retries: number;
  inputTokens: number; cachedTokens: number | null; outputTokens: number;
  models: Record<string, number>;    // model name -> calls
}

type At = { at: number };            // ms since the run started

export type RunEvent = At & (
  | { t: "run.started"; runId: string; appUrl: string; purpose?: string; maxTesters: number }
  | { t: "casting.capture"; capture: Capture }
  | { t: "casting.check"; check: CastingCheck }
  | { t: "tester.cast"; tester: Tester }
  | { t: "tester.status"; testerId: string; status: TesterStatus }
  | { t: "tester.frame"; testerId: string; step: number; maxSteps: number; screenId: string;
      capture: Capture; pointer?: { x: number; y: number; clicked: boolean }; thought?: string }
  | { t: "screen.seen"; screen: Screen }
  | { t: "edge.walked"; from: string; to: string; testerId: string }
  | { t: "problem.upsert"; finding: Finding }          // added or updated (same id)
  | { t: "wave.finished"; wave: number; newProblems: number; hiddenEstimate: number | null }
  | { t: "usage"; usage: UsageSnapshot }
  | { t: "run.finished"; reason: string; stats: RunStats }
  | { t: "run.failed"; message: string }               // themed message; details stay in server logs
  | { t: "fix.applying"; findingId: string }
  | { t: "fix.applied"; findingId: string; after: Capture; changed: Rect }
  | { t: "fix.failed"; findingId: string }
  | { t: "retest.result"; findingId: string; testerId: string; before: Outcome; after: Outcome; cleared?: boolean; seen?: string[] }
  | { t: "fix.verdict"; findingId: string; verdict: Verdict; through: number; total: number; cleared?: number }
);

export type RunEventType = RunEvent["t"];

/** HTTP API (all JSON, Node runtime):
 *  POST /api/runs                         body StartRunRequest  -> StartRunResponse
 *  GET  /api/runs/[id]/events             text/event-stream; each message `data: <RunEvent JSON>`;
 *                                          replays the whole log from the start, then live events;
 *                                          sends `event: end` after run.finished/run.failed when no fix is running
 *  POST /api/runs/[id]/stop               -> { ok: true }
 *  POST /api/runs/[id]/fix                body { findingId } -> { ok: true }; progress arrives as fix.* events
 *  GET  /api/runs/[id]/captures/[file]    image/png
 *  The run id "demo" replays the recorded run in fixtures/runs/demo at its original pace.
 */
export interface StartRunRequest { url: string; purpose?: string; maxTesters?: number }
export interface StartRunResponse { runId: string }
