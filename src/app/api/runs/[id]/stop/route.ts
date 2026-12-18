import { loadRun, requestStop } from "@/engine/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RUN_ID_PATTERN = /^[a-z0-9-]+$/;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!RUN_ID_PATTERN.test(id)) return Response.json({ error: "Run not found" }, { status: 404 });
  if (id === "demo") return Response.json({ ok: true }); // nothing live to stop
  // Check the run exists first: the Postgres store would otherwise say ok for any id.
  if (!(await loadRun(id))) return Response.json({ error: "Run not found" }, { status: 404 });
  if (!(await requestStop(id))) return Response.json({ error: "Run not found" }, { status: 404 });
  return Response.json({ ok: true });
}
