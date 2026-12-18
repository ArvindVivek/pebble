import { getRun } from "@/engine/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "demo") return Response.json({ ok: true }); // nothing live to stop
  const handle = getRun(id);
  if (!handle) return Response.json({ error: "Run not found" }, { status: 404 });
  handle.stopRequested = true;
  return Response.json({ ok: true });
}
