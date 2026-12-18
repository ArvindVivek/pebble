import { z } from "zod";
import { getRun } from "@/engine/store";
import { applyFix } from "@/engine/fix";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FixRequestSchema = z.object({ findingId: z.string().min(1).max(40) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "demo") {
    return Response.json({ error: "The demo run cannot be fixed" }, { status: 400 });
  }
  const handle = getRun(id);
  if (!handle) return Response.json({ error: "Run not found" }, { status: 404 });
  const body = await req.json().catch(() => null);
  const parsed = FixRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body: { findingId }" }, { status: 400 });
  }
  const finding = handle.findings.byId(parsed.data.findingId);
  if (!finding) return Response.json({ error: "Unknown problem" }, { status: 404 });
  if (handle.fixRunning) return Response.json({ ok: true }); // one fix at a time
  void applyFix(handle, finding.id); // progress arrives as fix.* events
  return Response.json({ ok: true });
}
