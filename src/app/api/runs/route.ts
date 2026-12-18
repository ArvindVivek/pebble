import { z } from "zod";
import type { NextRequest } from "next/server";
import { createRun } from "@/engine/store";
import { executeRun, clampMaxTesters } from "@/engine/run";
import { checkStartUrl } from "@/engine/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const StartRunRequestSchema = z.object({
  url: z.string().min(1).max(2000),
  purpose: z.string().max(200).optional(),
  maxTesters: z.number().int().optional(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = StartRunRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Send a JSON body: { url, purpose?, maxTesters? }" }, { status: 400 });
  }
  const check = await checkStartUrl(parsed.data.url, req.headers.get("host") ?? undefined);
  if (!check.ok) {
    return Response.json({ error: check.reason }, { status: 400 });
  }
  const handle = createRun(
    check.url.toString(),
    parsed.data.purpose,
    clampMaxTesters(parsed.data.maxTesters),
  );
  void executeRun(handle); // the run streams its own progress over SSE
  return Response.json({ runId: handle.id });
}
