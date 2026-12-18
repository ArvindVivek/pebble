import type { NextRequest } from "next/server";
import type { RunEvent } from "@/contracts/run";
import { loadRun, subscribe, isEnded, logEnded, demoEvents, type RunHandle } from "@/engine/store";
import { isPgStore, pgReadEvents } from "@/engine/pg-store";
import { streamDemoEvents } from "@/engine/replay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A stream lives as long as the run it watches; the browser reconnects after.
export const maxDuration = 800;

const RUN_ID_PATTERN = /^[a-z0-9-]+$/;

const SSE_HEADERS = {
  "content-type": "text/event-stream",
  "cache-control": "no-cache, no-transform",
  connection: "keep-alive",
  "x-accel-buffering": "no",
} as const;

const HEARTBEAT_MS = 15000;
/** How often a stream on another instance checks the database for new events. */
const POLL_MS = 700;
/** A run or fix that has said nothing for this long has died with its instance; end the stream. */
const IDLE_END_MS = 150_000;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!RUN_ID_PATTERN.test(id)) return Response.json({ error: "Run not found" }, { status: 404 });

  if (id === "demo") return demoStream(req);

  const handle = await loadRun(id);
  if (!handle) return Response.json({ error: "Run not found" }, { status: 404 });
  // The run is going on in another instance: follow it through the database.
  if (isPgStore() && !handle.active && !isEnded(handle)) return pollStream(req, handle);

  const encoder = new TextEncoder();
  let closed = false;
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      let unsub: () => void = () => {};
      const heartbeat: ReturnType<typeof setInterval> = setInterval(() => send(": ping\n\n"), HEARTBEAT_MS);
      const stop = () => {
        clearInterval(heartbeat);
        unsub();
        cleanup = () => {};
      };
      cleanup = stop;
      const finish = () => {
        if (closed) return;
        closed = true;
        stop();
        req.signal.removeEventListener("abort", finish);
        try {
          controller.close();
        } catch {
          // already closed by the platform
        }
      };

      // Replay the whole log first, so a reload looks identical to a live run.
      for (const ev of handle.events) send(`data: ${JSON.stringify(ev)}\n\n`);
      // A local run with no process behind it died with its instance; end the stream.
      if (isEnded(handle) || !handle.active) {
        send("event: end\ndata: {}\n\n");
        finish();
        return;
      }
      unsub = subscribe(handle, (ev) => {
        send(`data: ${JSON.stringify(ev)}\n\n`);
        if (isEnded(handle)) {
          send("event: end\ndata: {}\n\n");
          finish();
        }
      });
      if (req.signal.aborted) {
        finish();
        return;
      }
      req.signal.addEventListener("abort", finish);
    },
    cancel() {
      closed = true;
      cleanup();
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}

function pollStream(req: NextRequest, handle: RunHandle): Response {
  const encoder = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const onAbort = () => {
        closed = true;
      };
      req.signal.addEventListener("abort", onAbort);
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const seen: RunEvent[] = [...handle.events];
      for (const ev of seen) send(`data: ${JSON.stringify(ev)}\n\n`);
      let lastNews = Date.now();
      let lastPing = Date.now();
      try {
        while (!closed && !logEnded(seen) && Date.now() - lastNews < IDLE_END_MS) {
          await new Promise((r) => setTimeout(r, POLL_MS));
          if (closed) break;
          const fresh = await pgReadEvents(handle.id, seen.length);
          for (const ev of fresh) {
            seen.push(ev);
            send(`data: ${JSON.stringify(ev)}\n\n`);
          }
          if (fresh.length > 0) lastNews = Date.now();
          if (Date.now() - lastPing > HEARTBEAT_MS) {
            send(": ping\n\n");
            lastPing = Date.now();
          }
        }
        send("event: end\ndata: {}\n\n");
      } catch (err) {
        console.error(`[pebble] event poll for run ${handle.id} failed:`, err);
      } finally {
        closed = true;
        req.signal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      closed = true;
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}

function demoStream(req: NextRequest): Response {
  if (!demoEvents()) {
    return Response.json({ error: "No demo recorded yet" }, { status: 404 });
  }
  const encoder = new TextEncoder();
  const abort = new AbortController();
  const onRequestAbort = () => abort.abort();
  req.signal.addEventListener("abort", onRequestAbort);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      try {
        await streamDemoEvents(send, abort.signal, req.nextUrl.searchParams.get("instant") === "1");
      } finally {
        closed = true;
        req.signal.removeEventListener("abort", onRequestAbort);
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}
