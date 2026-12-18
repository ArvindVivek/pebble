"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { currentWave, newProblemsInWave, type RunState, type TesterRun } from "@/lib/run-state";
import { useRun } from "@/lib/use-run";
import { MapScreen } from "./map-screen";
import { PebbleAvatar } from "./PebbleAvatar";
import { RunHeader } from "./RunHeader";
import { Skeleton } from "./Skeleton";
import { TesterCard } from "./TesterCard";
import { Tip } from "./Tip";
import { WaveCounter } from "./WaveCounter";

const SLOTS = 8;
const OUTCOMES = ["stuck", "slowed", "through"] as const;
type Outcome = (typeof OUTCOMES)[number];
const isOutcome = (s: string): s is Outcome => (OUTCOMES as readonly string[]).includes(s);

function CastingScene({ state }: { state: RunState }) {
  const reduced = useReducedMotion();
  const capture = state.capture;
  if (!capture) {
    return (
      <div className="flex flex-col items-center gap-6">
        <Skeleton className="h-[440px] w-[720px]" />
      </div>
    );
  }
  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col items-center gap-5"
    >
      <div className="relative w-[min(720px,80vw)] overflow-hidden rounded-lg border border-line">
        <div className="flex h-5 items-center gap-1.5 border-b border-line bg-surface px-2.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="block h-1.5 w-1.5 rounded-full bg-line-strong" aria-hidden="true" />
          ))}
        </div>
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={capture.src} srcSet={`${capture.src} 1x, ${capture.src2x} 2x`}
            width={capture.width} height={capture.height}
            alt="A capture of the app being tested"
            className="block w-full"
          />
          <motion.div
            aria-hidden="true"
            className="absolute inset-x-0 h-16 bg-[linear-gradient(to_bottom,transparent,#8C9BFF26,transparent)]"
            initial={{ top: "-10%" }}
            animate={{ top: "110%" }}
            transition={{ duration: 2.4, ease: "linear", repeat: Infinity }}
            style={reduced ? { display: "none" } : undefined}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {state.checks.map((check) => (
          <motion.span
            key={check.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 28 }}
            className="flex items-center gap-1.5 rounded-chip border border-line bg-surface px-3 py-1.5 text-label"
          >
            <Tip label={check.evidence}>
              {check.flagged ? (
                <TriangleAlert size={14} strokeWidth={1.75} style={{ color: "var(--color-slowed)" }} aria-hidden="true" />
              ) : (
                <CircleCheck size={14} strokeWidth={1.75} style={{ color: "var(--color-through)" }} aria-hidden="true" />
              )}
              <span className="sr-only">{check.label}</span>
            </Tip>
            <span className={check.flagged ? "text-fg" : "text-fg-3"}>{check.label}</span>
          </motion.span>
        ))}
      </div>
    </motion.div>
  );
}

function FinishedShelf({ testers }: { testers: TesterRun[] }) {
  const reduced = useReducedMotion();
  const finished = testers.filter((t) => isOutcome(t.status));
  const count = (o: Outcome) => finished.filter((t) => t.status === o).length;

  return (
    <div className="flex min-h-[64px] flex-wrap items-center gap-x-6 gap-y-3 border-t border-line bg-surface px-4 py-3">
      <span className="text-micro uppercase text-fg-3">
        {finished.length === 0 ? "Waiting for the first finisher" : "Finished"}
      </span>
      <span className="flex items-center gap-2">
        <AnimatePresence>
          {finished.map((t) => (
            <motion.span
              key={t.id}
              layoutId={`pebble-${t.id}`}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 28 }}
              title={`${t.role} — ${t.status}`}
            >
              <PebbleAvatar seed={t.seed} situations={t.situations} size={28} status={t.status} />
            </motion.span>
          ))}
        </AnimatePresence>
      </span>
      <span className="ml-auto flex items-center gap-4 text-label">
        {(["through", "slowed", "stuck"] as const).map((o) => (
          <span key={o} className={`flex items-center gap-1.5 ${count(o) === 0 ? "text-fg-3" : o === "stuck" ? "text-stuck" : o === "slowed" ? "text-slowed" : "text-through"}`}>
            <span className="nums tabular-nums">{count(o)}</span>
            {o === "through" ? "got through" : o}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Screen (b): casting and the live run. Blocking — only Stop is clickable. */
export function RunScreen({ runId }: { runId: string }) {
  const { state, connection, stop, stopping } = useRun(runId);
  const router = useRouter();
  const reduced = useReducedMotion();
  // Coming back to a finished run opens straight on the map, never a rerun.
  const [showMap, setShowMap] = useState(() => state.phase === "done");
  const mountedAt = useRef(0);
  useEffect(() => {
    mountedAt.current = Date.now();
  }, []);
  const [shelf, setShelf] = useState<string[]>([]);
  const holding = useRef<Set<string>>(new Set());
  const shelfTimers = useRef<number[]>([]);
  const [noteVisible, setNoteVisible] = useState(false);
  const lastWaveCount = useRef(0);
  const [elapsedTick, setElapsedTick] = useState(0);

  const testers = useMemo(
    () => state.testerOrder.map((id) => state.testers[id]).filter((t): t is TesterRun => Boolean(t)),
    [state.testerOrder, state.testers],
  );
  // More than 8 testers can be cast (maxTesters allows it); keep the newest
  // cast in the 8 slots so later waves are not hidden off the end of the list.
  const slotTesters = testers.length > SLOTS ? testers.slice(-SLOTS) : testers;

  // Elapsed: the newest event time, plus wall time since it, ticking while running.
  useEffect(() => {
    if (state.phase !== "running") return;
    const started = Date.now();
    const base = state.lastAt;
    const i = window.setInterval(() => {
      setElapsedTick(base + (Date.now() - started));
    }, 500);
    return () => window.clearInterval(i);
  }, [state.phase, state.lastAt]);
  const elapsed = state.phase === "running" ? Math.max(elapsedTick, state.lastAt) : state.lastAt;

  // Finished testers hold on their card, then their pebble lands on the shelf.
  useEffect(() => {
    for (const t of testers) {
      if (isOutcome(t.status) && !shelf.includes(t.id) && !holding.current.has(t.id)) {
        holding.current.add(t.id);
        const timer = window.setTimeout(() => {
          shelfTimers.current = shelfTimers.current.filter((id) => id !== timer);
          setShelf((s) => (s.includes(t.id) ? s : [...s, t.id]));
        }, t.status === "stuck" ? 2500 : 1200);
        shelfTimers.current.push(timer);
      }
    }
  }, [testers, shelf]);
  useEffect(() => () => {
    for (const timer of shelfTimers.current) window.clearTimeout(timer);
    shelfTimers.current = [];
  }, []);

  // The wave note holds for three seconds after a new problem lands.
  const problemsNow = Object.keys(state.findings).length;
  useEffect(() => {
    if (problemsNow <= lastWaveCount.current) return;
    lastWaveCount.current = problemsNow;
    const show = window.setTimeout(() => setNoteVisible(true), 0);
    const hide = window.setTimeout(() => setNoteVisible(false), 3000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [problemsNow]);

  // Done: hold for a beat, then the map assembles. A run that finished long
  // ago arrives whole within a second of opening, so it skips the hold.
  useEffect(() => {
    if (state.phase !== "done") return;
    const replayed = Date.now() - mountedAt.current < 1000;
    const t = window.setTimeout(() => setShowMap(true), replayed ? 0 : 1500);
    return () => window.clearTimeout(t);
  }, [state.phase]);

  if (state.phase === "failed") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-canvas px-6 text-center">
        <PebbleAvatar seed="pebble" situations={["knows"]} size={64} />
        <h1 className="text-title">The testers could not get in.</h1>
        <p className="max-w-sm text-body text-fg-2">{state.failureMessage ?? "Something went wrong on our side."}</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="h-10 rounded-chip bg-fg px-5 text-label font-semibold text-on-fill transition-opacity duration-[120ms] hover:opacity-90"
        >
          Try again
        </button>
      </div>
    );
  }

  if (state.phase === "done" && showMap) {
    return <MapScreen state={state} runId={runId} />;
  }

  const wave = currentWave(state);
  const step = state.phase === "casting" ? 1 : 2;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <RunHeader
        appUrl={state.appUrl}
        faviconSrc={runId === "sample" ? "/sample/favicon.svg" : undefined}
        step={step}
        elapsedMs={state.phase === "casting" ? 0 : elapsed}
        mode="blocking"
        connection={connection}
        onStop={stop}
        stopping={stopping}
      />
      <WaveCounter
        wave={wave}
        wavesDone={state.waves.length}
        testers={testers.length}
        screens={state.screenOrder.length}
        problems={problemsNow}
        newThisWave={noteVisible ? newProblemsInWave(state, wave) : 0}
        hiddenEstimate={state.hiddenEstimate}
        state={state.phase === "casting" ? "casting" : state.phase === "done" ? "stopped" : "running"}
        stopReason={state.phase === "done" ? (state.finishReason ?? undefined) : undefined}
      />

      <main className="relative flex flex-1 flex-col overflow-hidden">
        <div className="bg-dots flex-1 overflow-y-auto p-4">
          <div className="mx-auto grid max-w-[1400px] grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: SLOTS }, (_, i) => {
              const tester = slotTesters[i];
              if (tester && shelf.includes(tester.id)) {
                // This tester has flown to the shelf; the slot rests empty.
                return (
                  <div
                    key={`done-${tester.id}`}
                    aria-hidden="true"
                    className="h-[270px] rounded-card border border-dashed border-line"
                  />
                );
              }
              if (!tester || state.phase === "casting") {
                return <Skeleton key={`slot-${i}`} className="h-[270px]" />;
              }
              return (
                <motion.div
                  key={tester.id}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1], delay: (i % 4) * 0.06 }}
                >
                  <TesterCard
                    tester={tester}
                    status={tester.status}
                    variant="live"
                    frame={tester.frame}
                    pointer={tester.pointer}
                    thought={tester.thought}
                    step={tester.step}
                    maxSteps={tester.maxSteps}
                  />
                </motion.div>
              );
            })}
          </div>
        </div>

        <AnimatePresence>
          {state.phase === "casting" && (
            <motion.div
              key="casting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="bg-canvas/90 absolute inset-0 z-30 flex items-center justify-center backdrop-blur-[2px]"
            >
              <CastingScene state={state} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <FinishedShelf testers={testers} />
    </div>
  );
}
