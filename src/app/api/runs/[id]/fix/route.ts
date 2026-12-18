import { z } from "zod";
import { after } from "next/server";
import { loadRun, flush } from "@/engine/store";
import { applyFix } from "@/engine/fix";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The retest re-runs the same testers after this response returns.
export const maxDuration = 800;

const RUN_ID_PATTERN = /^[a-z0-9-]+$/;

const FixRequestSchema = z.object({ findingId: z.string().min(1).max(40) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!RUN_ID_PATTERN.test(id)) return Response.json({ error: "Run not found" }, { status: 404 });
  if (id === "demo") {
    return Response.json({ error: "The demo run cannot be fixed" }, { status: 400 });
  }
  const handle = await loadRun(id);
  if (!handle) return Response.json({ error: "Run not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const parsed = FixRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body: { findingId }" }, { status: 400 });
  }
  const finding = handle.findings.byId(parsed.data.findingId);
  if (!finding) return Response.json({ error: "Unknown problem" }, { status: 404 });
  if (handle.fixRunning) {
    // One fix at a time, on any instance. Say so rather than pretending it started.
    return Response.json({ error: "Another fix is still running. Wait for it to finish." }, { status: 409 });
  }
  const wasActive = handle.active;
  handle.active = true;
  // applyFix emits fix.applying before its first await; flushing it below means
  // a fresh event stream on any instance sees the fix under way.
  const done = applyFix(handle, finding.id).finally(() => {
    // Keep active while the run itself is still going; clear it once the run is over.
    handle.active = wasActive && !handle.finished && !handle.failed;
  });
  after(async () => {
    await done;
    await flush(handle);
  });
  await flush(handle);
  return Response.json({ ok: true });
}
