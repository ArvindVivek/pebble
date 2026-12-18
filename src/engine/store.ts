/**
 * The run registry. Every event is appended to the run's log and fanned out to
 * live SSE subscribers. Locally the log is .data/runs/<runId>/events.jsonl with
 * captures under captures/; on a hosted deployment it is Postgres (pg-store.ts),
 * so any instance can rebuild and stream a run. Either way a run can be re-read
 * later: events come from the log, and meta carries what the log cannot express
 * (full screen URLs, needed to open a screen for a fix).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Page } from "playwright";
import type { Capture, Outcome, RunEvent, Screen, Tester } from "@/contracts/run";
import { Findings } from "./findings";
import { capture, VIEWPORTS } from "./browser";
import {
  isPgStore,
  pgAppendEvent,
  pgReadEvents,
  pgPutCapture,
  pgGetCapture,
  pgPutMeta,
  pgGetMeta,
  pgRequestStop,
  pgRegisterRun,
} from "./pg-store";

const DATA_DIR = path.join(process.cwd(), ".data", "runs");
export const DEMO_DIR = path.join(process.cwd(), "fixtures", "runs", "demo");

/** An event without its `at` stamp; the store adds that on emit. */
type WithoutAt<T> = T extends { at: number } ? Omit<T, "at"> : never;
export type EmittedEvent = WithoutAt<RunEvent>;

export interface ScreenInfo {
  screen: Screen;
  /** Full URL of the screen, kept only in meta.json, never in the event log. */
  url: string;
}

export interface RunHandle {
  id: string;
  dir: string;
  appUrl: string;
  purpose?: string;
  maxTesters: number;
  startedAt: number;
  finished: boolean;
  failed: boolean;
  fixRunning: boolean;
  stopRequested: boolean;
  events: RunEvent[];
  subscribers: Set<(ev: RunEvent) => void>;
  screens: Map<string, ScreenInfo>;
  /** Screens already emitted or being captured; claimed synchronously so parallel testers cannot double-emit. */
  seenScreens: Set<string>;
  edges: Map<string, { from: string; to: string; testerIds: string[] }>;
  findings: Findings;
  testers: Map<string, Tester>;
  testerOutcomes: Map<string, Outcome>;
  /** True while this process is running the run or a fix on it; only then is the in-memory handle current. */
  active: boolean;
  /** Ordered chain of pending database writes (Postgres store only). */
  writes: Promise<void>;
  /** Captures taken by this process, served from memory before the database has them. */
  captures: Map<string, Buffer>;
}

const runs = new Map<string, RunHandle>();

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

export function newRunId(): string {
  return `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function createRun(appUrl: string, purpose: string | undefined, maxTesters: number): RunHandle {
  const id = newRunId();
  const pg = isPgStore();
  const dir = pg ? "" : path.join(DATA_DIR, id);
  if (!pg) ensureDir(path.join(dir, "captures"));
  const handle: RunHandle = {
    id,
    dir,
    appUrl,
    ...(purpose ? { purpose } : {}),
    maxTesters,
    startedAt: Date.now(),
    finished: false,
    failed: false,
    fixRunning: false,
    stopRequested: false,
    events: [],
    subscribers: new Set(),
    screens: new Map(),
    seenScreens: new Set(),
    edges: new Map(),
    findings: new Findings(),
    testers: new Map(),
    testerOutcomes: new Map(),
    active: true,
    writes: Promise.resolve(),
    captures: new Map(),
  };
  runs.set(id, handle);
  if (pg) queueWrite(handle, () => pgRegisterRun(id));
  return handle;
}

/** Append a database write to the handle's ordered chain; failures are logged, never thrown. */
function queueWrite(handle: RunHandle, fn: () => Promise<void>): void {
  handle.writes = handle.writes.then(fn).catch((err) => {
    console.error(`[pebble] write for run ${handle.id} failed:`, err);
  });
}

/** Wait until every queued write for this run has landed. */
export function flush(handle: RunHandle): Promise<void> {
  return handle.writes;
}

/**
 * The current state of a run, for a request that may land on any instance.
 * An in-memory handle is trusted only while this process is running it;
 * otherwise the run is rebuilt from the store so fixes made elsewhere show.
 */
export async function loadRun(id: string): Promise<RunHandle | undefined> {
  const live = runs.get(id);
  if (live && (live.active || !isPgStore())) return live;
  if (!isPgStore()) return getRun(id);
  const events = await pgReadEvents(id);
  if (events.length === 0) return undefined;
  const meta = await pgGetMeta<MetaFile>(id);
  const handle = rebuildHandle(id, "", events, meta);
  runs.set(id, handle);
  return handle;
}

/** Ask a run to stop at the end of its current wave, wherever it is running. */
export async function requestStop(id: string): Promise<boolean> {
  const live = runs.get(id);
  if (live) live.stopRequested = true;
  if (isPgStore()) {
    await pgRequestStop(id);
    return true;
  }
  return Boolean(live) || hasRun(id);
}

export function getRun(id: string): RunHandle | undefined {
  const live = runs.get(id);
  if (live) return live;
  const loaded = loadRunFromDisk(id);
  if (loaded) runs.set(id, loaded);
  return loaded;
}

export function hasRun(id: string): boolean {
  return runs.has(id) || fs.existsSync(path.join(DATA_DIR, id, "events.jsonl"));
}

/** True when the event stream for this run can be closed (run over, no fix running). */
export function isEnded(handle: RunHandle): boolean {
  return (handle.finished || handle.failed) && !handle.fixRunning;
}

/** True once a log shows the run over and every fix it started settled. */
export function logEnded(events: RunEvent[]): boolean {
  let over = false;
  let fixes = 0;
  for (const ev of events) {
    if (ev.t === "run.finished" || ev.t === "run.failed") over = true;
    else if (ev.t === "fix.applying") fixes += 1;
    else if (ev.t === "fix.verdict" || ev.t === "fix.failed") fixes -= 1;
  }
  return over && fixes <= 0;
}

/** Screen identity: a hash of origin plus path. Query and hash do not make a new screen. */
export function screenIdOf(url: string): string {
  try {
    const u = new URL(url);
    return crypto.createHash("sha1").update(`${u.origin}${u.pathname}`).digest("hex").slice(0, 10);
  } catch {
    return "offsite";
  }
}

async function pageTitle(page: Page): Promise<string> {
  return page.evaluate(() => {
    const h1 = document.querySelector("h1")?.textContent ?? "";
    return (document.title || h1.replace(/\s+/g, " ").trim() || "Untitled page").slice(0, 80);
  });
}

export function noteEdge(handle: RunHandle, from: string, to: string, testerId: string): void {
  if (from === to) return;
  const key = `${from}->${to}`;
  const edge = handle.edges.get(key) ?? { from, to, testerIds: [] };
  if (edge.testerIds.includes(testerId)) return;
  edge.testerIds.push(testerId);
  handle.edges.set(key, edge);
  emit(handle, { t: "edge.walked", from, to, testerId });
}

/**
 * Called whenever a tester arrives somewhere new. Emits screen.seen for a new
 * screen (depth = shortest steps from the entry screen) and relaxes the depth
 * when a shorter path shows up. Returns the screen id the tester is on now.
 */
export async function noteScreen(
  handle: RunHandle,
  page: Page,
  testerId: string,
  device: "desktop" | "phone",
  prevScreenId: string | null,
): Promise<string | null> {
  const url = page.url();
  const id = screenIdOf(url);
  if (id === prevScreenId) return prevScreenId;

  if (!handle.seenScreens.has(id)) {
    // Claim the screen synchronously, before any await, so parallel testers
    // arriving on the same screen emit it exactly once.
    handle.seenScreens.add(id);
    try {
      const prevDepth = prevScreenId !== null ? (handle.screens.get(prevScreenId)?.screen.depth ?? 0) : 0;
      const png = await capture(page);
      const size = VIEWPORTS[device];
      const screen: Screen = {
        id,
        title: await pageTitle(page),
        path: new URL(url).pathname,
        capture: saveCapture(handle, `screen-${id}`, png, size.width, size.height, device),
        depth: prevScreenId !== null ? prevDepth + 1 : 0,
      };
      handle.screens.set(id, { screen, url });
      emit(handle, { t: "screen.seen", screen });
    } catch (err) {
      // Release the claim so a later tester can capture this screen again.
      if (!handle.screens.has(id)) handle.seenScreens.delete(id);
      throw err;
    }
  } else {
    const existing = handle.screens.get(id);
    if (existing && prevScreenId !== null) {
      const prevDepth = handle.screens.get(prevScreenId)?.screen.depth ?? 0;
      if (prevDepth + 1 < existing.screen.depth) {
        existing.screen.depth = prevDepth + 1;
        emit(handle, { t: "screen.seen", screen: existing.screen });
      }
    }
  }
  if (prevScreenId !== null) noteEdge(handle, prevScreenId, id, testerId);
  return id;
}

export function emit(handle: RunHandle, ev: EmittedEvent): RunEvent {
  const full = { ...ev, at: Date.now() - handle.startedAt } as RunEvent;
  const seq = handle.events.length;
  handle.events.push(full);
  if (isPgStore()) queueWrite(handle, () => pgAppendEvent(handle.id, seq, full));
  else fs.appendFileSync(path.join(handle.dir, "events.jsonl"), JSON.stringify(full) + "\n");
  for (const sub of handle.subscribers) sub(full);
  return full;
}

export function subscribe(handle: RunHandle, fn: (ev: RunEvent) => void): () => void {
  handle.subscribers.add(fn);
  return () => handle.subscribers.delete(fn);
}

export function captureUrl(runId: string, name: string): string {
  return `/api/runs/${runId}/captures/${name}.png`; // the captures route serves only *.png names
}

export function saveCapture(
  handle: RunHandle,
  name: string,
  png: Buffer,
  width: number,
  height: number,
  device: "desktop" | "phone",
): Capture {
  if (isPgStore()) {
    // Written before any later event that names it, so a reader on another instance never sees a dangling capture.
    handle.captures.set(name, png);
    queueWrite(handle, () => pgPutCapture(handle.id, name, png));
  } else {
    fs.writeFileSync(path.join(handle.dir, "captures", `${name}.png`), png);
  }
  // The PNG is taken at deviceScaleFactor 2; we serve the same file for src and
  // src2x rather than resampling, so both point at the crisp image.
  const src = captureUrl(handle.id, name);
  return { src, src2x: src, width, height, device };
}

export function capturePath(runId: string, name: string): string | undefined {
  const base = runId === "demo" ? DEMO_DIR : path.join(DATA_DIR, runId);
  const file = path.join(base, "captures", `${name}.png`);
  return fs.existsSync(file) ? file : undefined;
}

/** A capture's PNG bytes from wherever it lives: the demo fixture, this process, the database, or disk. */
export async function readCapture(runId: string, name: string): Promise<Buffer | undefined> {
  if (runId !== "demo") {
    const cached = runs.get(runId)?.captures.get(name);
    if (cached) return cached;
    if (isPgStore()) return pgGetCapture(runId, name);
  }
  const file = capturePath(runId, name);
  return file ? fs.readFileSync(file) : undefined;
}

interface MetaFile {
  appUrl: string;
  purpose?: string;
  maxTesters: number;
  screenUrls: Record<string, string>;
  testerOutcomes: Record<string, Outcome>;
}

function writeMeta(handle: RunHandle): void {
  const meta: MetaFile = {
    appUrl: handle.appUrl,
    ...(handle.purpose ? { purpose: handle.purpose } : {}),
    maxTesters: handle.maxTesters,
    screenUrls: Object.fromEntries([...handle.screens.entries()].map(([id, s]) => [id, s.url])),
    testerOutcomes: Object.fromEntries(handle.testerOutcomes),
  };
  if (isPgStore()) queueWrite(handle, () => pgPutMeta(handle.id, meta));
  else fs.writeFileSync(path.join(handle.dir, "meta.json"), JSON.stringify(meta, null, 2));
}

/** Persist what a later fix needs; called at wave boundaries and at run end. */
export function persistMeta(handle: RunHandle): void {
  try {
    writeMeta(handle);
  } catch (err) {
    console.error("[pebble] could not write run meta:", err);
  }
}

function readEventsFile(file: string): RunEvent[] {
  const out: RunEvent[] = [];
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push(JSON.parse(trimmed) as RunEvent);
    } catch {
      // A torn last line after a crash is skipped, not fatal.
    }
  }
  return out;
}

/** Rebuild a run handle from its event log and meta file, after a restart. */
function loadRunFromDisk(id: string): RunHandle | undefined {
  const dir = path.join(DATA_DIR, id);
  const logFile = path.join(dir, "events.jsonl");
  if (!fs.existsSync(logFile)) return undefined;
  const events = readEventsFile(logFile);
  if (events.length === 0) return undefined;
  let meta: MetaFile | undefined;
  try {
    meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8")) as MetaFile;
  } catch {
    // meta.json is optional for viewing; fixes just will not find screen URLs.
  }
  return rebuildHandle(id, dir, events, meta);
}

/** Rebuild a run handle from its event log and meta, wherever they were stored. */
function rebuildHandle(id: string, dir: string, events: RunEvent[], meta: MetaFile | undefined): RunHandle {
  const handle: RunHandle = {
    id,
    dir,
    appUrl: "",
    maxTesters: 8,
    startedAt: Date.now() - (events[events.length - 1]?.at ?? 0),
    finished: false,
    failed: false,
    fixRunning: false,
    stopRequested: true, // a restarted run is never still running
    events,
    subscribers: new Set(),
    screens: new Map(),
    seenScreens: new Set(),
    edges: new Map(),
    findings: new Findings(),
    testers: new Map(),
    testerOutcomes: new Map(),
    active: false,
    writes: Promise.resolve(),
    captures: new Map(),
  };

  const screenUrls: Record<string, string> = {};
  let fixesStarted = 0;
  let fixesEnded = 0;
  if (meta) {
    handle.appUrl = meta.appUrl;
    handle.purpose = meta.purpose;
    handle.maxTesters = meta.maxTesters;
    Object.assign(screenUrls, meta.screenUrls);
    for (const [testerId, outcome] of Object.entries(meta.testerOutcomes)) {
      handle.testerOutcomes.set(testerId, outcome);
    }
  }

  for (const ev of events) {
    switch (ev.t) {
      case "run.started":
        handle.appUrl = ev.appUrl;
        handle.maxTesters = ev.maxTesters;
        break;
      case "tester.cast":
        handle.testers.set(ev.tester.id, ev.tester);
        break;
      case "tester.status":
        if (ev.status === "through" || ev.status === "slowed" || ev.status === "stuck") {
          handle.testerOutcomes.set(ev.testerId, ev.status);
        }
        break;
      case "screen.seen": {
        handle.seenScreens.add(ev.screen.id);
        const existing = handle.screens.get(ev.screen.id);
        if (!existing || ev.screen.depth < existing.screen.depth) {
          handle.screens.set(ev.screen.id, { screen: ev.screen, url: screenUrls[ev.screen.id] ?? "" });
        }
        break;
      }
      case "edge.walked": {
        const key = `${ev.from}->${ev.to}`;
        const edge = handle.edges.get(key) ?? { from: ev.from, to: ev.to, testerIds: [] };
        if (!edge.testerIds.includes(ev.testerId)) edge.testerIds.push(ev.testerId);
        handle.edges.set(key, edge);
        break;
      }
      case "problem.upsert": {
        if (!handle.findings.byId(ev.finding.id)) handle.findings.list.push(ev.finding);
        else handle.findings.list[handle.findings.list.findIndex((f) => f.id === ev.finding.id)] = ev.finding;
        break;
      }
      case "run.finished":
        handle.finished = true;
        break;
      case "run.failed":
        handle.failed = true;
        break;
      case "fix.applying":
        fixesStarted += 1;
        break;
      case "fix.verdict":
      case "fix.failed":
        fixesEnded += 1;
        break;
    }
  }
  // A fix still under way in another process; cleared once its verdict lands.
  handle.fixRunning = fixesStarted > fixesEnded;
  return handle;
}

/** The recorded demo log, or undefined when no demo has been recorded yet. */
export function demoEvents(): RunEvent[] | undefined {
  const file = path.join(DEMO_DIR, "events.jsonl");
  if (!fs.existsSync(file)) return undefined;
  const events = readEventsFile(file);
  return events.length > 0 ? events : undefined;
}

/**
 * One recorded real fix per testable demo problem (fixtures/runs/demo/fixes.jsonl),
 * grouped by finding, so the browser can replay "Try this fix" without a model call.
 */
export function demoFixEvents(): Record<string, RunEvent[]> {
  const file = path.join(DEMO_DIR, "fixes.jsonl");
  if (!fs.existsSync(file)) return {};
  const byFinding: Record<string, RunEvent[]> = {};
  for (const ev of readEventsFile(file)) {
    if (!("findingId" in ev)) continue;
    (byFinding[ev.findingId] ??= []).push(ev);
  }
  return byFinding;
}

/** Test helper: drop all in-memory runs so each case starts clean. */
export function resetRuns(): void {
  runs.clear();
}
