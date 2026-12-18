/**
 * Postgres persistence for hosted deployments. On a serverless host each
 * request may land on a different instance, so the event log, captures, run
 * meta and the stop flag live in the database instead of on local disk; any
 * instance can rebuild a run from here and stream it.
 *
 * Chosen when PEBBLE_STORE=pg, or on Vercel when DATABASE_URL is set. Local
 * development and the tests keep the file store.
 */
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { RunEvent } from "@/contracts/run";

export function isPgStore(): boolean {
  if (process.env.PEBBLE_STORE === "pg") return true;
  if (process.env.PEBBLE_STORE === "fs") return false;
  return process.env.VERCEL === "1" && Boolean(process.env.DATABASE_URL);
}

let sqlClient: NeonQueryFunction<false, false> | null = null;
let schemaReady: Promise<void> | null = null;

function sql(): NeonQueryFunction<false, false> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set; cannot use the Postgres run store");
  sqlClient ??= neon(url);
  return sqlClient;
}

/** Create the tables once per instance; idempotent. */
function ready(): Promise<void> {
  schemaReady ??= (async () => {
    const q = sql();
    await q`create table if not exists pebble_events (
      run_id text not null, seq integer not null, body jsonb not null,
      primary key (run_id, seq))`;
    await q`create table if not exists pebble_captures (
      run_id text not null, name text not null, png bytea not null,
      primary key (run_id, name))`;
    await q`create table if not exists pebble_runs (
      run_id text primary key, meta jsonb, stop boolean not null default false,
      created_at timestamptz not null default now())`;
  })().catch((err) => {
    schemaReady = null; // retry on the next call
    throw err;
  });
  return schemaReady;
}

export async function pgAppendEvent(runId: string, seq: number, ev: RunEvent): Promise<void> {
  await ready();
  await sql()`insert into pebble_events (run_id, seq, body) values (${runId}, ${seq}, ${JSON.stringify(ev)}::jsonb)
    on conflict do nothing`;
}

/** Events from `fromSeq` on, in order. */
export async function pgReadEvents(runId: string, fromSeq = 0): Promise<RunEvent[]> {
  await ready();
  const rows = (await sql()`select body from pebble_events where run_id = ${runId} and seq >= ${fromSeq}
    order by seq`) as { body: RunEvent }[];
  return rows.map((r) => r.body);
}

export async function pgPutCapture(runId: string, name: string, png: Buffer): Promise<void> {
  await ready();
  await sql()`insert into pebble_captures (run_id, name, png) values (${runId}, ${name}, ${"\\x" + png.toString("hex")}::bytea)
    on conflict (run_id, name) do update set png = excluded.png`;
}

export async function pgGetCapture(runId: string, name: string): Promise<Buffer | undefined> {
  await ready();
  const rows = (await sql()`select encode(png, 'base64') as b64 from pebble_captures
    where run_id = ${runId} and name = ${name}`) as { b64: string }[];
  const row = rows[0];
  return row ? Buffer.from(row.b64, "base64") : undefined;
}

export async function pgPutMeta(runId: string, meta: unknown): Promise<void> {
  await ready();
  await sql()`insert into pebble_runs (run_id, meta) values (${runId}, ${JSON.stringify(meta)}::jsonb)
    on conflict (run_id) do update set meta = excluded.meta`;
}

export async function pgGetMeta<T>(runId: string): Promise<T | undefined> {
  await ready();
  const rows = (await sql()`select meta from pebble_runs where run_id = ${runId}`) as { meta: T | null }[];
  return rows[0]?.meta ?? undefined;
}

export async function pgRequestStop(runId: string): Promise<void> {
  await ready();
  await sql()`insert into pebble_runs (run_id, stop) values (${runId}, true)
    on conflict (run_id) do update set stop = true`;
}

export async function pgStopRequested(runId: string): Promise<boolean> {
  await ready();
  const rows = (await sql()`select stop from pebble_runs where run_id = ${runId}`) as { stop: boolean }[];
  return rows[0]?.stop ?? false;
}

/** Live runs started in the last `minutes`, for the hosted rate limit. */
export async function pgRecentRunCount(minutes: number): Promise<number> {
  await ready();
  const rows = (await sql()`select count(*)::int as n from pebble_runs
    where created_at > now() - make_interval(mins => ${minutes})`) as { n: number }[];
  return rows[0]?.n ?? 0;
}

export async function pgRegisterRun(runId: string): Promise<void> {
  await ready();
  await sql()`insert into pebble_runs (run_id) values (${runId}) on conflict do nothing`;
}
