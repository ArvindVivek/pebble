import type { NextRequest } from "next/server";
import { getRun, subscribe, isEnded, demoEvents } from "@/engine/store";
import { streamDemoEvents } from "@/engine/replay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SSE_HEADERS = {
  "content-type": "text/event-stream",
  "cache-control": "no-cache, no-transform",
  connection: "keep-alive",
  "x-accel-buffering": "no",
} as const;

const HEARTBEAT_MS = 15000;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (id === "demo") return demoStream(req);

  const handle = getRun(id);
  if (!handle) return Response.json({ error: "Run not found" }, { status: 404 });

  const encoder = new TextEncoder();
  let closed = false;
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
      const finish = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsub();
        try {
          controller.close();
        } catch {
          // already closed by the platform
        }
      };

      // Replay the whole log first, so a reload looks identical to a live run.
      for (const ev of handle.events) send(`data: ${JSON.stringify(ev)}\n\n`);
      if (isEnded(handle)) {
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
      req.signal.addEventListener("abort", finish);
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
        await streamDemoEvents(send, req.signal);
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });
  return new Response(stream, { headers: SSE_HEADERS });
}
