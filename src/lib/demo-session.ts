"use client";

/**
 * The "Try an example" demo, played entirely in the browser from one recorded
 * real run (fixtures/runs/demo): no model calls, however many times it is
 * opened. It lives at module level, outside any component, so moving between
 * the run, the map and a problem never restarts it, and a fix keeps going
 * while you look at something else. A reload after one full viewing opens
 * straight on the finished map.
 */
import type { RunEvent, RunStats } from "@/contracts/run";
import { applyEvent, emptyRun, reduceRun, type RunState } from "./run-state";

export interface DemoLog {
  events: RunEvent[];
  /** One recorded real fix per testable problem, keyed by finding id. */
  fixes: Record<string, RunEvent[]>;
}

export interface DemoSnapshot {
  state: RunState;
  fixPending: string | null;
}

/**
 * The recorded run took 86s. Playing at 0.45x the gaps, with no gap over
 * 1.5s, makes it about 38s: short enough to show live, still paced like
 * testers thinking.
 */
export const RUN_SPEED = 0.45;
export const RUN_MAX_GAP_MS = 1500;
/** A recorded fix and retest took about 40s; this plays it in about 12s. */
export const FIX_SPEED = 0.3;
export const FIX_MAX_GAP_MS = 3000;
/** The pause between pressing "Try this fix" and the first sign of work. */
const FIX_START_MS = 350;

const SEEN_KEY = "pebble-demo-seen";
const FIXES_KEY = "pebble-demo-fixes";

/** Rewrite each event's time onto the compressed clock, so the elapsed timer agrees. */
export function pace(events: RunEvent[], speed: number, maxGap: number, startAt = 0): { event: RunEvent; delay: number }[] {
  let last = events[0]?.at ?? 0;
  let clock = 0;
  return events.map((event) => {
    clock += Math.min(Math.max(event.at - last, 0) * speed, maxGap);
    last = event.at;
    return { event: { ...event, at: Math.round(startAt + clock) } as RunEvent, delay: Math.round(clock) };
  });
}

/** What a stop adds to the log: open visits end, then the run finishes. */
export function stopEvents(state: RunState): RunEvent[] {
  // A live stop ends each visit where it is, which counts as slowed (decideOutcome in tester.ts).
  const ended: RunEvent[] = state.testerOrder
    .filter((id) => state.testers[id]?.status === "running")
    .map((testerId) => ({ t: "tester.status", at: state.lastAt, testerId, status: "slowed" }));
  const after = ended.reduce(applyEvent, state);
  return [...ended, { t: "run.finished", at: after.lastAt + 1, reason: "Stopped early — here is what we found so far", stats: stopStats(after) }];
}

function stopStats(s: RunState): RunStats {
  const testers = Object.values(s.testers);
  return {
    testers: s.testerOrder.length,
    screens: s.screenOrder.length,
    problems: Object.keys(s.findings).length,
    through: testers.filter((t) => t.status === "through").length,
    slowed: testers.filter((t) => t.status === "slowed").length,
    stuck: testers.filter((t) => t.status === "stuck").length,
  };
}

function readSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null; // private browsing
  }
}

function writeSession(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // private browsing: the demo just replays on reload
  }
}

function storedFixes(): string[] {
  try {
    const parsed: unknown = JSON.parse(readSession(FIXES_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export class DemoSession {
  private snapshot: DemoSnapshot = { state: emptyRun(), fixPending: null };
  private listeners = new Set<() => void>();
  private timers: number[] = [];
  private log: DemoLog | null = null;
  private loading: Promise<DemoLog | null> | null = null;
  private status: "idle" | "playing" | "done" = "idle";
  /** Events of the run still to play, so "instant" can fast-forward. */
  private pending: RunEvent[] = [];
  /** Set when a page asks for instant while the log is still loading. */
  private wantInstant = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  private set(next: Partial<DemoSnapshot>) {
    this.snapshot = { ...this.snapshot, ...next };
    for (const l of this.listeners) l();
  }

  private apply(event: RunEvent) {
    const state = applyEvent(this.snapshot.state, event);
    this.set({ state });
    if (event.t === "run.finished") {
      this.status = "done";
      writeSession(SEEN_KEY, "1");
    }
  }

  private load(): Promise<DemoLog | null> {
    if (this.log) return Promise.resolve(this.log);
    this.loading ??= fetch("/api/demo")
      .then((r) => {
        if (!r.ok) throw new Error(`demo log returned ${r.status}`);
        return r.json() as Promise<DemoLog>;
      })
      .then((log) => {
        this.log = log;
        return log;
      })
      .catch((error) => {
        console.error("pebble: demo log failed", error);
        this.loading = null;
        return null;
      });
    return this.loading;
  }

  /** Begin (or join) the demo. `instant` skips straight to the finished run. */
  start(instant: boolean) {
    if (instant) this.wantInstant = true;
    if (this.status === "playing" && instant) return this.fastForward();
    if (this.status !== "idle") return;
    this.status = "playing";
    void this.load().then((log) => {
      if (!log) {
        this.status = "idle";
        this.set({
          state: applyEvent(this.snapshot.state, {
            t: "run.failed",
            at: 0,
            message: "The example could not load. Please refresh the page.",
          }),
        });
        return;
      }
      if (instant || this.wantInstant || readSession(SEEN_KEY) === "1") {
        this.finishAtOnce(log);
        return;
      }
      const paced = pace(log.events, RUN_SPEED, RUN_MAX_GAP_MS);
      this.pending = paced.map((p) => p.event);
      for (const { event, delay } of paced) {
        this.timers.push(
          window.setTimeout(() => {
            this.pending.shift();
            this.apply(event);
          }, 200 + delay),
        );
      }
    });
  }

  private finishAtOnce(log: DemoLog) {
    this.clearTimers();
    const run = pace(log.events, RUN_SPEED, RUN_MAX_GAP_MS).map((p) => p.event);
    let state = reduceRun(run);
    // Fixes tried before a reload come back already finished.
    for (const id of storedFixes()) {
      const fix = log.fixes[id];
      if (!fix) continue;
      for (const { event } of pace(fix, FIX_SPEED, FIX_MAX_GAP_MS, state.lastAt)) state = applyEvent(state, event);
    }
    this.status = "done";
    writeSession(SEEN_KEY, "1");
    this.set({ state, fixPending: null });
  }

  private fastForward() {
    if (!this.log) return;
    this.clearTimers();
    let state = this.snapshot.state;
    for (const event of this.pending) state = applyEvent(state, event);
    this.pending = [];
    this.status = "done";
    writeSession(SEEN_KEY, "1");
    this.set({ state, fixPending: null });
  }

  /** Stop pressed: end where it stands, with the problems found so far. */
  stop() {
    if (this.status !== "playing") return;
    this.clearTimers();
    this.pending = [];
    for (const event of stopEvents(this.snapshot.state)) this.apply(event);
    if (this.snapshot.fixPending !== null) this.set({ fixPending: null });
  }

  /** Watch the whole recorded run again from the start. */
  replay() {
    this.clearTimers();
    this.pending = [];
    this.status = "idle";
    this.wantInstant = false;
    try {
      window.sessionStorage.removeItem(SEEN_KEY);
      window.sessionStorage.removeItem(FIXES_KEY);
    } catch {
      // private browsing
    }
    this.set({ state: emptyRun(), fixPending: null });
    this.start(false);
  }

  hasRecordedFix(findingId: string): boolean {
    return Boolean(this.log?.fixes[findingId]);
  }

  /** Replay the recorded real fix for this problem, on the compressed clock. */
  tryFix(findingId: string) {
    if (this.snapshot.fixPending) return;
    const fix = this.log?.fixes[findingId];
    if (!fix) return;
    this.set({ fixPending: findingId });
    writeSession(FIXES_KEY, JSON.stringify([...new Set([...storedFixes(), findingId])]));
    const startAt = this.snapshot.state.lastAt;
    for (const { event, delay } of pace(fix, FIX_SPEED, FIX_MAX_GAP_MS, startAt)) {
      this.timers.push(
        window.setTimeout(() => {
          this.apply(event);
          if (event.t === "fix.applying") this.set({ fixPending: null });
        }, FIX_START_MS + delay),
      );
    }
  }

  private clearTimers() {
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
  }
}

let session: DemoSession | null = null;

export function demoSession(): DemoSession {
  session ??= new DemoSession();
  return session;
}

const SERVER_SNAPSHOT: DemoSnapshot = { state: emptyRun(), fixPending: null };
export function serverDemoSnapshot(): DemoSnapshot {
  return SERVER_SNAPSHOT;
}
