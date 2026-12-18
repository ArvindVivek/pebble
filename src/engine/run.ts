/**
 * The conductor: casting, then waves of four testers in parallel. After each
 * wave it computes a Chao1 estimate of hidden problems and decides whether to
 * stop. Any unexpected error is logged in detail to the console and turned into
 * a calm run.failed event.
 */
import type { RunStats, Tester } from "@/contracts/run";
import { emit, flush, persistMeta, type RunHandle } from "./store";
import { isPgStore, pgStopRequested } from "./pg-store";
import { runCastingChecks, castWave, OpenError } from "./casting";
import { runVisit } from "./tester";

export const DEFAULT_MAX_TESTERS = 8;
// A hard ceiling so a runaway purpose cannot burn a whole afternoon.
export const HARD_CAP_TESTERS = 40;
/**
 * No new wave starts after this much wall time. A hosted invocation may live
 * 800 s; a wave of four visits has taken well under 4 minutes, so starting the
 * last wave by 8 minutes leaves room for it to finish and the log to flush.
 */
export const WAVE_START_BUDGET_MS = 8 * 60_000;

export function clampMaxTesters(requested: number | undefined): number {
  if (requested === undefined || Number.isNaN(requested)) return DEFAULT_MAX_TESTERS;
  return Math.max(1, Math.min(HARD_CAP_TESTERS, Math.round(requested)));
}

/**
 * Chao1 over problems: S observed plus a correction from the rare counts,
 * f1 = problems found by exactly one tester, f2 = by exactly two.
 * chao1 = S + f1^2 / (2 f2), or S + f1 (f1 - 1) / 2 when f2 = 0.
 */
export function chao1(finderCounts: number[]): { chao1: number; hiddenEstimate: number } {
  const s = finderCounts.length;
  const f1 = finderCounts.filter((c) => c === 1).length;
  const f2 = finderCounts.filter((c) => c === 2).length;
  const chao = f2 > 0 ? s + (f1 * f1) / (2 * f2) : s + (f1 * (f1 - 1)) / 2;
  return { chao1: chao, hiddenEstimate: chao - s };
}

export interface StopInput {
  wave: number;
  hiddenEstimate: number | null;
  testers: number;
  maxTesters: number;
  stopRequested: boolean;
}

/**
 * The stop rule: Stop pressed wins; under one hidden problem ends it, but only
 * after 2 waves (one wave cannot estimate rarity); the tester budget ends it.
 * Returns the run.finished reason, or null to cast another wave.
 */
export function stopReason(input: StopInput): string | null {
  if (input.stopRequested) return "Stopped";
  if (input.wave >= 2 && input.hiddenEstimate !== null && input.hiddenEstimate < 1) {
    return "Likely found most problems";
  }
  if (input.testers >= input.maxTesters) return `Reached ${input.testers} testers`;
  return null;
}

export function computeStats(handle: RunHandle): RunStats {
  let through = 0;
  let slowed = 0;
  let stuck = 0;
  for (const outcome of handle.testerOutcomes.values()) {
    if (outcome === "through") through += 1;
    else if (outcome === "slowed") slowed += 1;
    else stuck += 1;
  }
  return {
    testers: through + slowed + stuck,
    screens: handle.screens.size,
    problems: handle.findings.list.length,
    through,
    slowed,
    stuck,
  };
}

function calmMessage(err: unknown): string {
  if (err instanceof OpenError) {
    return "We could not open that link. Check that it is public and try again.";
  }
  return "The testers ran into a problem and could not finish. Please try again.";
}

/** How often a wave checks the database for a Stop pressed on another instance. */
const STOP_POLL_MS = 2000;

/**
 * On Vercel the Stop request usually lands on a different instance, which can
 * only set the flag in Postgres. Testers check handle.stopRequested before each
 * step, so copy the flag in while the wave runs, not just after it: a wave can
 * last minutes, and Stop used to look broken for all of them.
 */
function watchForStop(handle: RunHandle): ReturnType<typeof setInterval> | undefined {
  if (!isPgStore()) return undefined;
  return setInterval(() => {
    if (handle.stopRequested) return;
    pgStopRequested(handle.id)
      .then((stop) => {
        if (stop) handle.stopRequested = true;
      })
      .catch(() => {});
  }, STOP_POLL_MS);
}

export async function executeRun(handle: RunHandle): Promise<void> {
  try {
    emit(handle, {
      t: "run.started",
      runId: handle.id,
      appUrl: handle.appUrl,
      ...(handle.purpose ? { purpose: handle.purpose } : {}),
      maxTesters: handle.maxTesters,
    });

    const casting = await runCastingChecks(handle);
    let wave = 0;
    let sentTesters = 0;
    let reason: string | null = null;

    while (reason === null) {
      wave += 1;
      const testers: Tester[] = await castWave(handle, wave, casting);
      for (const tester of testers) {
        handle.testers.set(tester.id, tester);
        emit(handle, { t: "tester.cast", tester });
        emit(handle, { t: "tester.status", testerId: tester.id, status: "queued" });
      }
      sentTesters += testers.length;

      const problemsBefore = handle.findings.list.length;
      // A wave of four runs in parallel: four browsers, four lives at once.
      const stopWatch = watchForStop(handle);
      try {
        await Promise.all(testers.map((tester) => runVisit({ handle, tester })));
      } finally {
        clearInterval(stopWatch);
      }
      persistMeta(handle);
      if (!handle.stopRequested && isPgStore()) {
        handle.stopRequested = await pgStopRequested(handle.id).catch(() => false);
      }
      const outOfTime = Date.now() - handle.startedAt > WAVE_START_BUDGET_MS;

      const newProblems = handle.findings.list.length - problemsBefore;
      const { hiddenEstimate } = chao1(handle.findings.finderCounts());
      emit(handle, { t: "wave.finished", wave, newProblems, hiddenEstimate });

      reason = stopReason({
        wave,
        hiddenEstimate,
        testers: sentTesters,
        maxTesters: handle.maxTesters,
        stopRequested: handle.stopRequested,
      });
      if (reason === null && outOfTime) reason = "Time is up — here is what we found";
    }

    handle.finished = true;
    emit(handle, { t: "run.finished", reason, stats: computeStats(handle) });
    persistMeta(handle);
  } catch (err) {
    console.error(`[pebble] run ${handle.id} failed:`, err);
    handle.failed = true;
    emit(handle, { t: "run.failed", message: calmMessage(err) });
  } finally {
    await flush(handle);
    handle.active = false;
  }
}
