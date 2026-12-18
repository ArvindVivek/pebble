import { demoEvents, demoFixEvents } from "@/engine/store";

export const runtime = "nodejs";
// The recording only changes with a deploy, so the build bakes it in.
export const dynamic = "force-static";

/** The whole recorded demo run plus its recorded fixes, for the browser to play. */
export function GET() {
  const events = demoEvents();
  if (!events) return Response.json({ error: "No demo recorded yet" }, { status: 404 });
  return Response.json({ events, fixes: demoFixEvents() });
}
