import { z } from "zod";
import { after, type NextRequest } from "next/server";
import { createRun, flush } from "@/engine/store";
import { isPgStore, pgRecentRunCount } from "@/engine/pg-store";
import { executeRun, clampMaxTesters } from "@/engine/run";
import { checkStartUrl } from "@/engine/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// A run keeps working after this response returns (see after() below); the
// host's longest allowed invocation. run.ts stops casting waves well before it.
export const maxDuration = 800;

/**
 * Hosted only: live runs spend the shared model allowance, so a public
 * deployment caps how many may start per hour. The recorded demo is always free.
 */
function runsPerHour(): number {
  const n = Number(process.env.PEBBLE_RUNS_PER_HOUR ?? "6");
  return Number.isFinite(n) && n >= 0 ? n : 6;
}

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
  if (isPgStore()) {
    const recent = await pgRecentRunCount(60).catch(() => 0);
    if (recent >= runsPerHour()) {
      return Response.json(
        { error: "Pebble is busy right now. Try the example run, or come back in an hour." },
        { status: 429 },
      );
    }
  }
  const handle = createRun(
    check.url.toString(),
    parsed.data.purpose,
    clampMaxTesters(parsed.data.maxTesters),
  );
  // The run streams its own progress over SSE. after() keeps a serverless
  // invocation alive until it ends; locally it simply runs in the background.
  // executeRun emits run.started before its first await, so the flush below
  // puts it in the log before the client opens the event stream.
  const done = executeRun(handle);
  after(async () => {
    await done;
    await flush(handle);
  });
  await flush(handle);
  return Response.json({ runId: handle.id });
}
