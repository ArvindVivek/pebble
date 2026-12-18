/**
 * Copy a hosted run from Postgres to local disk, so record-demo.ts can turn it
 * into the replayable demo:
 *   node --env-file=.env.local --import tsx src/engine/pull-run.ts <runId>
 *   npx tsx src/engine/record-demo.ts <runId>
 * Writes .data/runs/<runId>/{events.jsonl,meta.json,captures/*.png}.
 */
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const runId = process.argv[2];
const url = process.env.DATABASE_URL ?? "";
if (!runId || !url) {
  console.error("Usage: node --env-file=.env.local --import tsx src/engine/pull-run.ts <runId>");
  process.exit(1);
}

async function main(url: string) {
  const sql = neon(url);
  const dir = path.join(process.cwd(), ".data", "runs", runId);
  fs.mkdirSync(path.join(dir, "captures"), { recursive: true });

  const events = (await sql`select body from pebble_events where run_id = ${runId} order by seq`) as { body: unknown }[];
  if (events.length === 0) {
    console.error(`No events for run ${runId}`);
    process.exit(1);
  }
  fs.writeFileSync(path.join(dir, "events.jsonl"), events.map((r) => JSON.stringify(r.body)).join("\n") + "\n");

  const caps = (await sql`select name, encode(png, 'base64') as b64 from pebble_captures where run_id = ${runId}`) as {
    name: string;
    b64: string;
  }[];
  for (const c of caps) fs.writeFileSync(path.join(dir, "captures", `${c.name}.png`), Buffer.from(c.b64, "base64"));

  const meta = (await sql`select meta from pebble_runs where run_id = ${runId}`) as { meta: unknown }[];
  if (meta[0]?.meta) fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta[0].meta, null, 2));

  console.log(`Pulled run ${runId}: ${events.length} events, ${caps.length} captures.`);
}

void main(url);
