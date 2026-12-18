"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { RunEvent, RunStats } from "@/contracts/run";
import { applyEvent, emptyRun, reduceRun, type RunState } from "./run-state";
import { SAMPLE_EVENTS, sampleFixEvents } from "./sample-run";
import { demoSession, serverDemoSnapshot } from "./demo-session";

export type Connection = "live" | "reconnecting";

const SAMPLE_FIX_KEY = "pebble-sample-fixes";
const SAMPLE_SEEN_KEY = "pebble-sample-seen";
/** Sample events never play more than 1.2s apart, so there is no dead air. */
const MAX_SAMPLE_GAP = 1200;
/** A repeat visit fast-forwards: the film has been seen, the map is the point. */
const SEEN_GAP = 30;

export interface UseRunResult {
  state: RunState;
  connection: Connection;
  /** Set from press to fix.applying; the UI shows the loading state. */
  fixPending: string | null;
  /** True from the Stop press until the run reports it has finished. */
  stopping: boolean;
  stop: () => void;
  tryFix: (findingId: string) => void;
  /** Start the run over from the beginning (the recorded demo only). */
  replay?: () => void;
}

/**
 * The last state seen for each live run. Going back to a run after reading a
 * problem starts from here instead of an empty page, and the stream's replay of
 * events already applied is skipped, so the page never rebuilds from scratch.
 */
const runCache = new Map<string, RunState>();

function readSampleFixes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(SAMPLE_FIX_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeSampleFix(id: string) {
  try {
    window.sessionStorage.setItem(SAMPLE_FIX_KEY, JSON.stringify([...new Set([...readSampleFixes(), id])]));
  } catch {
    // Private browsing; the fix just will not survive a reload.
  }
}

function sampleSeen(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(SAMPLE_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markSampleSeen() {
  try {
    window.sessionStorage.setItem(SAMPLE_SEEN_KEY, "1");
  } catch {
    // Private browsing.
  }
}

export function useRun(runId: string, opts?: { instant?: boolean }): UseRunResult {
  const demo = useDemoRun(runId === "demo", opts?.instant ?? false);
  const stream = useStreamRun(runId, opts);
  return runId === "demo" ? demo : stream;
}

function useDemoRun(enabled: boolean, instant: boolean): UseRunResult {
  const session = demoSession();
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot, serverDemoSnapshot);
  useEffect(() => {
    if (enabled) session.start(instant);
  }, [enabled, instant, session]);
  const stop = useCallback(() => session.stop(), [session]);
  const tryFix = useCallback((findingId: string) => session.tryFix(findingId), [session]);
  const replay = useCallback(() => session.replay(), [session]);
  return { state: snap.state, connection: "live", fixPending: snap.fixPending, stopping: false, stop, tryFix, replay };
}

function useStreamRun(runId: string, opts?: { instant?: boolean }): UseRunResult {
  const [state, setState] = useState<RunState>(() =>
    runId === "sample" && (opts?.instant ?? false) ? reduceRun(SAMPLE_EVENTS) : (runCache.get(runId) ?? emptyRun()),
  );
  const [connection, setConnection] = useState<Connection>("live");
  const [fixPending, setFixPending] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const timers = useRef<number[]>([]);
  const esRef = useRef<EventSource | null>(null);
  const reconnected = useRef(false);
  const stopped = useRef(false);
  /** Events the next stream will replay that the state already holds. */
  const skip = useRef(0);
  const applied = useRef(state.eventCount);

  useEffect(() => {
    if (runId !== "sample" && runId !== "demo" && state.eventCount > 0) runCache.set(runId, state);
  }, [runId, state]);

  // The recorded demo can skip its pacing when the page needs the whole run.
  const eventsUrl = `/api/runs/${runId}/events${runId === "demo" && opts?.instant ? "?instant=1" : ""}`;

  const apply = useCallback((event: RunEvent) => {
    if (skip.current > 0) {
      skip.current -= 1;
      return;
    }
    applied.current += 1;
    setState((s) => applyEvent(s, event));
  }, []);

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  useEffect(() => {
    if (runId === "demo") return;
    stopped.current = false;
    reconnected.current = false;

    if (runId === "sample") {
      const instant = opts?.instant ?? false;
      if (instant) {
        // The whole run is already in the initial state; replay stored fixes on top.
        for (const event of readSampleFixes().flatMap((id) => sampleFixEvents(id))) {
          timers.current.push(window.setTimeout(() => apply(event), 0));
        }
        return () => clearTimers();
      }
      let last = 0;
      let elapsed = 200;
      const gap = sampleSeen() ? SEEN_GAP : MAX_SAMPLE_GAP;
      const all = [...SAMPLE_EVENTS, ...readSampleFixes().flatMap((id) => sampleFixEvents(id))];
      all.forEach((event, i) => {
        elapsed += Math.min(Math.max(event.at - last, 0), gap);
        last = event.at;
        const atMs = elapsed;
        timers.current.push(
          window.setTimeout(() => {
            apply(event);
            if (i === all.length - 1) markSampleSeen();
          }, atMs),
        );
      });
      return () => clearTimers();
    }

    let disposed = false;
    const connect = () => {
      if (disposed) return;
      // Every stream replays the run's log from the start; skip what is already shown.
      skip.current = applied.current;
      const es = new EventSource(eventsUrl);
      esRef.current = es;
      es.onopen = () => {
        reconnected.current = false;
        setConnection("live");
      };
      es.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data) as RunEvent;
          apply(event);
          if (event.t === "fix.applying" || event.t === "fix.failed") setFixPending(null);
        } catch (error) {
          console.error("pebble: bad event payload", error);
        }
      };
      es.addEventListener("end", () => {
        es.close();
        setConnection("live");
      });
      es.onerror = () => {
        if (disposed || stopped.current) return;
        es.close();
        if (!reconnected.current) {
          reconnected.current = true;
          setConnection("reconnecting");
          timers.current.push(window.setTimeout(connect, 1500));
        } else {
          // One retry failed: keep the last good frame and stay quiet about it.
          setConnection("live");
        }
      };
    };
    connect();

    return () => {
      disposed = true;
      esRef.current?.close();
      clearTimers();
    };
  }, [runId, opts?.instant, eventsUrl, apply, clearTimers]);

  const stop = useCallback(() => {
    if (stopped.current) return;
    stopped.current = true;
    if (runId === "sample") {
      clearTimers();
      markSampleSeen();
      setState((s) => {
        if (s.phase === "done" || s.phase === "failed") return s;
        const stats: RunStats = {
          testers: s.testerOrder.length,
          screens: s.screenOrder.length,
          problems: Object.keys(s.findings).length,
          through: Object.values(s.testers).filter((t) => t.status === "through").length,
          slowed: Object.values(s.testers).filter((t) => t.status === "slowed").length,
          stuck: Object.values(s.testers).filter((t) => t.status === "stuck").length,
        };
        return applyEvent(s, {
          t: "run.finished", at: s.lastAt + 1, reason: "Stopped early — here is what we found so far", stats,
        });
      });
      return;
    }
    setStopping(true);
    fetch(`/api/runs/${runId}/stop`, { method: "POST" }).catch((error) => {
      console.error("pebble: stop failed", error);
      stopped.current = false;
      setStopping(false);
    });
  }, [clearTimers, runId]);

  const tryFix = useCallback((findingId: string) => {
    if (fixPending) return;
    if (runId === "sample") {
      const events = sampleFixEvents(findingId);
      if (events.length === 0) return;
      setFixPending(findingId);
      writeSampleFix(findingId);
      let elapsed = 0;
      for (const event of events) {
        elapsed += Math.max(event.at - 58_000 - elapsed, 0);
        const atMs = elapsed;
        timers.current.push(window.setTimeout(() => {
          apply(event);
          if (event.t === "fix.applying") setFixPending(null);
        }, atMs));
      }
      return;
    }
    setFixPending(findingId);
    fetch(`/api/runs/${runId}/fix`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ findingId }),
    })
      .then((response) => {
        if (!response.ok) throw new Error(`fix POST returned ${response.status}`);
        // The stream may have ended before the fix; fix.* events arrive on a fresh one.
        if (esRef.current && esRef.current.readyState === EventSource.CLOSED) {
          reconnected.current = false;
          esRef.current = null;
          skip.current = applied.current;
          const es = new EventSource(eventsUrl);
          esRef.current = es;
          es.onmessage = (message) => {
            try {
              const event = JSON.parse(message.data) as RunEvent;
              apply(event);
              if (event.t === "fix.applying" && event.findingId === findingId) setFixPending(null);
              if (event.t === "fix.failed" && event.findingId === findingId) setFixPending(null);
            } catch (error) {
              console.error("pebble: bad event payload", error);
            }
          };
          es.addEventListener("end", () => es.close());
          es.onerror = () => es.close();
        }
      })
      .catch((error) => {
        console.error("pebble: fix failed", error);
        setFixPending(null);
        setState((s) => applyEvent(s, { t: "fix.failed", at: s.lastAt + 1, findingId }));
      });
  }, [apply, eventsUrl, fixPending, runId]);

  const finished = state.phase === "done" || state.phase === "failed";
  return { state, connection, fixPending, stopping: stopping && !finished, stop, tryFix };
}
