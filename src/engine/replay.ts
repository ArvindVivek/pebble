/**
 * Run id "demo" is a recorded run replayed from fixtures/runs/demo at its
 * recorded pace (the `at` field of each event), so the film gets a fixed,
 * repeatable take. Captures are served from fixtures/runs/demo/captures/.
 */
import type { RunEvent } from "@/contracts/run";
import { demoEvents } from "./store";

export type DemoWriter = (chunk: string) => void;

const HEARTBEAT_MS = 15000;

/** Sleep that wakes early on abort and writes a heartbeat comment while waiting. */
function waitAbortable(ms: number, signal: AbortSignal, write: DemoWriter): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    if (ms <= 0) return resolve(true);
    const start = Date.now();
    let lastBeat = start;
    const timer = setInterval(() => {
      if (signal.aborted) {
        clearInterval(timer);
        return resolve(false);
      }
      if (Date.now() - start >= ms) {
        clearInterval(timer);
        return resolve(true);
      }
      if (Date.now() - lastBeat >= HEARTBEAT_MS) {
        lastBeat = Date.now();
        write(": ping\n\n");
      }
    }, 250);
  });
}

/**
 * Stream the demo log at its recorded pace, or all at once with `instant`
 * (a page opened straight onto a problem needs the whole run, not the film).
 * Returns false when no demo has been recorded yet. Ends with `event: end`
 * like a live run.
 */
export async function streamDemoEvents(write: DemoWriter, signal: AbortSignal, instant = false): Promise<boolean> {
  const events: RunEvent[] | undefined = demoEvents();
  if (!events) return false;
  write(": replay\n\n");
  let lastAt = 0;
  for (const ev of events) {
    const waitMs = instant ? 0 : Math.max(0, ev.at - lastAt);
    lastAt = ev.at;
    const alive = await waitAbortable(waitMs, signal, write);
    if (!alive) return true;
    write(`data: ${JSON.stringify(ev)}\n\n`);
  }
  const alive = await waitAbortable(instant ? 0 : 500, signal, write);
  if (alive) write("event: end\ndata: {}\n\n");
  return true;
}
