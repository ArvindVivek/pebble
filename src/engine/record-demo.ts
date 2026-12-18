/**
 * Record a finished run as the replayable demo:
 *   npx tsx src/engine/record-demo.ts <runId>
 * Copies .data/runs/<runId> into fixtures/runs/demo and rewrites capture URLs
 * to /api/runs/demo/captures/... so the replay serves its own copies.
 */
import fs from "node:fs";
import path from "node:path";

const runId = process.argv[2];
if (!runId || runId === "demo") {
  console.error("Usage: npx tsx src/engine/record-demo.ts <runId>");
  process.exit(1);
}

const srcDir = path.join(process.cwd(), ".data", "runs", runId);
const destDir = path.join(process.cwd(), "fixtures", "runs", "demo");
const srcLog = path.join(srcDir, "events.jsonl");

if (!fs.existsSync(srcLog)) {
  console.error(`No run found at ${srcLog}`);
  process.exit(1);
}

fs.mkdirSync(path.join(destDir, "captures"), { recursive: true });

let count = 0;
let rewritten = 0;
const out: string[] = [];
for (const line of fs.readFileSync(srcLog, "utf8").split("\n")) {
  if (!line.trim()) continue;
  count += 1;
  let json = line;
  if (json.includes(`/api/runs/${runId}/captures/`)) {
    json = json.split(`/api/runs/${runId}/captures/`).join("/api/runs/demo/captures/");
    rewritten += 1;
  }
  out.push(json);
}
fs.writeFileSync(path.join(destDir, "events.jsonl"), out.join("\n") + "\n");

const srcCaptures = path.join(srcDir, "captures");
let copied = 0;
if (fs.existsSync(srcCaptures)) {
  for (const file of fs.readdirSync(srcCaptures)) {
    if (!file.endsWith(".png")) continue;
    fs.copyFileSync(path.join(srcCaptures, file), path.join(destDir, "captures", file));
    copied += 1;
  }
}
const meta = path.join(srcDir, "meta.json");
if (fs.existsSync(meta)) fs.copyFileSync(meta, path.join(destDir, "meta.json"));

console.log(`Recorded demo from run ${runId}: ${count} events (${rewritten} capture URLs rewritten), ${copied} captures.`);
