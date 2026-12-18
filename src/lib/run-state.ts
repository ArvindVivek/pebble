/**
 * Pure run state. `reduceRun(events)` rebuilds the whole UI state from the
 * append-only event log, so a live run, a reload and a recorded replay all
 * look identical. `applyEvent` folds one event at a time (immutably).
 */
import type {
  Capture,
  CastingCheck,
  Edge,
  Finding,
  Outcome,
  Rect,
  RunEvent,
  RunStats,
  Screen,
  Tester,
  TesterStatus,
  UsageSnapshot,
  Verdict,
} from "@/contracts/run";

export type RunPhase = "casting" | "running" | "done" | "failed";
export type FixUiState = "idle" | "loading" | "applying" | "ready" | "untestable" | "error";

export interface TesterRun extends Tester {
  status: TesterStatus;
  step: number;
  maxSteps: number;
  screenId?: string;
  frame?: Capture;
  pointer?: { x: number; y: number; clicked: boolean };
  thought?: string;
}

export interface FixState {
  state: FixUiState;
  after?: Capture;
  changed?: Rect;
  retests: { testerId: string; before: Outcome; after: Outcome; cleared?: boolean; seen?: string[] }[];
  verdict?: Verdict;
  through?: number;
  total?: number;
  cleared?: number;
}

export interface WaveInfo {
  wave: number;
  newProblems: number;
  hiddenEstimate: number | null;
}

export interface RunState {
  phase: RunPhase;
  runId: string | null;
  appUrl: string;
  purpose: string | null;
  maxTesters: number;
  /** The app's first capture, shown during casting. */
  capture: Capture | null;
  checks: CastingCheck[];
  testers: Record<string, TesterRun>;
  /** Cast order. */
  testerOrder: string[];
  screens: Record<string, Screen>;
  /** First-visit order (drives map row order). */
  screenOrder: string[];
  /** edge.walked events merged: one entry per (from, to) with unique testerIds. */
  edges: Edge[];
  findings: Record<string, Finding>;
  /** Finding id -> the wave that first saw it. */
  problemFirstWave: Record<string, number>;
  /** Newest last. */
  waves: WaveInfo[];
  hiddenEstimate: number | null;
  usage: UsageSnapshot | null;
  stats: RunStats | null;
  finishReason: string | null;
  failureMessage: string | null;
  fixes: Record<string, FixState>;
  /** `at` of the newest event, ms since the run started. */
  lastAt: number;
  eventCount: number;
}

export function emptyRun(): RunState {
  return {
    phase: "casting",
    runId: null,
    appUrl: "",
    purpose: null,
    maxTesters: 0,
    capture: null,
    checks: [],
    testers: {},
    testerOrder: [],
    screens: {},
    screenOrder: [],
    edges: [],
    findings: {},
    problemFirstWave: {},
    waves: [],
    hiddenEstimate: null,
    usage: null,
    stats: null,
    finishReason: null,
    failureMessage: null,
    fixes: {},
    lastAt: 0,
    eventCount: 0,
  };
}

function fixStateFor(finding: Finding, previous?: FixState): FixState {
  return {
    state: finding.fix.testable
      ? previous && previous.state !== "untestable" ? previous.state : "idle"
      : "untestable",
    after: previous?.after,
    changed: previous?.changed,
    retests: previous?.retests ?? [],
    verdict: previous?.verdict,
    through: previous?.through,
    total: previous?.total,
    cleared: previous?.cleared,
  };
}

export function applyEvent(state: RunState, event: RunEvent): RunState {
  const base: RunState = { ...state, lastAt: event.at, eventCount: state.eventCount + 1 };

  switch (event.t) {
    case "run.started":
      return {
        ...base,
        phase: "casting",
        runId: event.runId,
        appUrl: event.appUrl,
        purpose: event.purpose ?? null,
        maxTesters: event.maxTesters,
      };

    case "casting.capture":
      return { ...base, capture: event.capture };

    case "casting.check":
      return {
        ...base,
        checks: state.checks.some((c) => c.id === event.check.id)
          ? state.checks.map((c) => (c.id === event.check.id ? event.check : c))
          : [...state.checks, event.check],
      };

    case "tester.cast":
      if (state.testers[event.tester.id]) {
        return { ...base, testers: { ...state.testers, [event.tester.id]: { ...state.testers[event.tester.id], ...event.tester } } };
      }
      return {
        ...base,
        testers: { ...state.testers, [event.tester.id]: { ...event.tester, status: "queued", step: 0, maxSteps: 0 } },
        testerOrder: [...state.testerOrder, event.tester.id],
      };

    case "tester.status": {
      const tester = state.testers[event.testerId];
      if (!tester) return base;
      const phase: RunPhase =
        event.status === "running" && state.phase === "casting" ? "running" : state.phase;
      return {
        ...base,
        phase,
        testers: { ...state.testers, [event.testerId]: { ...tester, status: event.status } },
      };
    }

    case "tester.frame": {
      const tester = state.testers[event.testerId];
      if (!tester) return base;
      return {
        ...base,
        phase: state.phase === "casting" ? "running" : state.phase,
        testers: {
          ...state.testers,
          [event.testerId]: {
            ...tester,
            status: tester.status === "queued" ? "running" : tester.status,
            step: event.step,
            maxSteps: event.maxSteps,
            screenId: event.screenId,
            frame: event.capture,
            pointer: event.pointer,
            thought: event.thought ?? tester.thought,
          },
        },
      };
    }

    case "screen.seen": {
      const known = state.screenOrder.includes(event.screen.id);
      return {
        ...base,
        screens: { ...state.screens, [event.screen.id]: event.screen },
        screenOrder: known ? state.screenOrder : [...state.screenOrder, event.screen.id],
      };
    }

    case "edge.walked": {
      const existing = state.edges.find((e) => e.from === event.from && e.to === event.to);
      if (existing) {
        if (existing.testerIds.includes(event.testerId)) return base;
        return {
          ...base,
          edges: state.edges.map((e) =>
            e === existing
              ? { ...e, testerIds: [...e.testerIds, event.testerId] }
              : e,
          ),
        };
      }
      return { ...base, edges: [...state.edges, { from: event.from, to: event.to, testerIds: [event.testerId] }] };
    }

    case "problem.upsert": {
      const finding = event.finding;
      const wave = state.testerOrder
        .map((id) => state.testers[id])
        .filter((t): t is TesterRun => Boolean(t) && (t.status === "running" || t.status === "queued"))
        .reduce((w, t) => Math.max(w, t.wave), 0) || undefined;
      return {
        ...base,
        findings: { ...state.findings, [finding.id]: finding },
        problemFirstWave: state.problemFirstWave[finding.id]
          ? state.problemFirstWave
          : { ...state.problemFirstWave, [finding.id]: wave ?? 1 },
        fixes: {
          ...state.fixes,
          [finding.id]: fixStateFor(finding, state.fixes[finding.id]),
        },
      };
    }

    case "wave.finished": {
      const wave: WaveInfo = {
        wave: event.wave,
        newProblems: event.newProblems,
        hiddenEstimate: event.hiddenEstimate,
      };
      return {
        ...base,
        waves: state.waves.some((w) => w.wave === event.wave)
          ? state.waves.map((w) => (w.wave === event.wave ? wave : w))
          : [...state.waves, wave],
        hiddenEstimate: event.hiddenEstimate,
      };
    }

    case "usage":
      return { ...base, usage: event.usage };

    case "run.finished":
      return { ...base, phase: "done", stats: event.stats, finishReason: event.reason };

    case "run.failed":
      return { ...base, phase: "failed", failureMessage: event.message };

    case "fix.applying": {
      const fix = state.fixes[event.findingId] ?? { state: "idle", retests: [] };
      return { ...base, fixes: { ...state.fixes, [event.findingId]: { ...fix, state: "applying" } } };
    }

    case "fix.applied": {
      const fix = state.fixes[event.findingId] ?? { state: "idle", retests: [] };
      return {
        ...base,
        fixes: {
          ...state.fixes,
          [event.findingId]: { ...fix, state: "ready", after: event.after, changed: event.changed },
        },
      };
    }

    case "fix.failed": {
      const fix = state.fixes[event.findingId] ?? { state: "idle", retests: [] };
      return { ...base, fixes: { ...state.fixes, [event.findingId]: { ...fix, state: "error" } } };
    }

    case "retest.result": {
      const fix = state.fixes[event.findingId] ?? { state: "ready" as FixUiState, retests: [] as FixState["retests"] };
      const retests = [...fix.retests].filter((r) => r.testerId !== event.testerId);
      retests.push({
        testerId: event.testerId,
        before: event.before,
        after: event.after,
        ...(event.cleared !== undefined ? { cleared: event.cleared } : {}),
        ...(event.seen !== undefined ? { seen: event.seen } : {}),
      });
      return { ...base, fixes: { ...state.fixes, [event.findingId]: { ...fix, retests } } };
    }

    case "fix.verdict": {
      const fix = state.fixes[event.findingId] ?? { state: "idle", retests: [] };
      return {
        ...base,
        fixes: {
          ...state.fixes,
          [event.findingId]: {
            ...fix,
            state: fix.state === "error" ? "error" : "ready",
            verdict: event.verdict,
            through: event.through,
            total: event.total,
            ...(event.cleared !== undefined ? { cleared: event.cleared } : {}),
          },
        },
      };
    }

    default:
      // An event type from a newer server: keep the state we have.
      return base;
  }
}

export function reduceRun(events: RunEvent[]): RunState {
  return events.reduce(applyEvent, emptyRun());
}

/** Findings sorted by their 1-based pin number. */
export function sortedFindings(state: RunState): Finding[] {
  return Object.values(state.findings).sort((a, b) => a.index - b.index);
}

/** Testers sorted for the cast rail: stuck, then slowed, then through. */
export function railOrder(state: RunState): TesterRun[] {
  const rank: Record<string, number> = { stuck: 0, slowed: 1, through: 2, left: 3, running: 4, queued: 5 };
  return state.testerOrder
    .map((id) => state.testers[id])
    .filter((t): t is TesterRun => Boolean(t))
    .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
}

/** The wave currently on stage: running or queued testers, else the last finished wave. */
export function currentWave(state: RunState): number {
  const active = state.testerOrder
    .map((id) => state.testers[id])
    .filter((t): t is TesterRun => Boolean(t) && (t.status === "running" || t.status === "queued"));
  if (active.length > 0) return active[0].wave;
  if (state.waves.length > 0) return state.waves[state.waves.length - 1].wave;
  const cast = state.testerOrder.map((id) => state.testers[id]).filter((t): t is TesterRun => Boolean(t));
  return cast.length > 0 ? cast[cast.length - 1].wave : 1;
}

/** How many distinct problems were first seen during the given wave. */
export function newProblemsInWave(state: RunState, wave: number): number {
  return Object.values(state.problemFirstWave).filter((w) => w === wave).length;
}
