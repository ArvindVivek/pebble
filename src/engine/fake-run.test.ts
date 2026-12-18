// One whole run in fake mode: a tiny site served by node:http in-process, the
// fake model, and real Chromium. Zero network calls leave this machine.
process.env.PEBBLE_FAKE_MODEL = "1";

import http from "node:http";
import fs from "node:fs";
import { chromium } from "playwright";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { RunEvent } from "@/contracts/run";
import { createRun, subscribe, resetRuns } from "./store";
import { executeRun } from "./run";
import { resetUsage } from "./model";

const pages: Record<string, string> = {
  "/": `<!doctype html><html><head><title>Chess school</title></head><body>
    <h1>Chess school</h1>
    <p>Learn chess with short lessons.</p>
    <nav><a href="/">Home</a> <a href="/lessons">Chess lessons</a></nav>
    <a id="get-started" href="/lessons">Get started</a>
  </body></html>`,
  "/lessons": `<!doctype html><html><head><title>Chess lessons</title></head><body>
    <h1>Chess lessons</h1>
    <ul><li><a href="/start">Get started with lesson one</a></li></ul>
    <a href="/">Home</a>
  </body></html>`,
  "/start": `<!doctype html><html><head><title>Lesson one</title></head><body>
    <h1>You are started</h1>
    <p>Lesson one begins here.</p>
    <a href="/">Home</a>
  </body></html>`,
};

// Browser-backed: skipped when Playwright's Chromium is not installed here.
const hasChromium = fs.existsSync(chromium.executablePath());

let server: http.Server;
let baseUrl = "";
let handle: ReturnType<typeof createRun>;
const events: RunEvent[] = [];

beforeAll(async () => {
  if (!hasChromium) return;
  resetRuns();
  resetUsage();
  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const body = pages[url.pathname];
    if (body) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(body);
    } else {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  baseUrl = `http://127.0.0.1:${address.port}/`;

  handle = createRun(baseUrl, "Learn what confuses people", 8);
  const unsub = subscribe(handle, (ev) => events.push(ev));
  await executeRun(handle);
  unsub();
}, 120_000);

afterAll(async () => {
  if (!hasChromium) return;
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe.skipIf(!hasChromium)("a whole fake-mode run", () => {
  test("the event log starts run.started and ends run.finished", () => {
    expect(events[0]).toMatchObject({ t: "run.started", appUrl: baseUrl, maxTesters: 8 });
    const last = events[events.length - 1];
    expect(last.t).toBe("run.finished");
    if (last.t === "run.finished") {
      expect(last.reason).toBe("Likely found most problems");
      expect(last.stats).toEqual({ testers: 8, screens: 3, problems: 1, through: 8, slowed: 0, stuck: 0 });
    }
  });

  test("order: casting.capture, then the five checks, then the cast", () => {
    const types = events.map((e) => e.t);
    const startedIdx = types.indexOf("run.started");
    const captureIdx = types.indexOf("casting.capture");
    const checkIdx = types.indexOf("casting.check");
    const castIdx = types.indexOf("tester.cast");
    expect(startedIdx).toBe(0);
    expect(captureIdx).toBeGreaterThan(startedIdx);
    expect(checkIdx).toBeGreaterThan(captureIdx);
    expect(castIdx).toBeGreaterThan(checkIdx);
    const checkIds = events.filter((e) => e.t === "casting.check").map((e) => (e.t === "casting.check" ? e.check.id : ""));
    expect(checkIds).toEqual(["phone-layout", "unexplained-words", "page-weight", "tab-reach", "contrast"]);
    for (const e of events) {
      if (e.t === "casting.check") {
        expect(typeof e.check.flagged).toBe("boolean");
        expect(e.check.evidence.length).toBeGreaterThan(3);
        expect(e.check.label.length).toBeGreaterThan(3);
      }
    }
  });

  test("eight testers in two waves, each with a card and a reason", () => {
    const casts = events.filter((e) => e.t === "tester.cast");
    expect(casts).toHaveLength(8);
    for (const e of casts) {
      if (e.t !== "tester.cast") continue;
      const t = e.tester;
      expect(t.id).toMatch(/^w[12]-[1-4]$/);
      expect(t.role.length).toBeGreaterThan(2);
      expect(t.goal.length).toBeGreaterThan(5);
      expect(t.situations.length).toBeGreaterThanOrEqual(1);
      expect(t.situations.length).toBeLessThanOrEqual(2);
      expect(t.castReason.length).toBeGreaterThan(4);
      expect(t.seed).toMatch(/^[a-f0-9]+$/);
    }
    // Every wave has one tester with no limits besides knows or new.
    for (const wave of [1, 2]) {
      const waveTesters = casts.filter((e) => e.t === "tester.cast" && e.tester.wave === wave);
      expect(waveTesters).toHaveLength(4);
      expect(
        waveTesters.some((e) => e.t === "tester.cast" && e.tester.situations.every((s) => s === "knows" || s === "new")),
      ).toBe(true);
    }
    // Cast is followed by a queued status.
    const statuses = events.filter((e) => e.t === "tester.status");
    expect(statuses.filter((e) => e.t === "tester.status" && e.status === "queued")).toHaveLength(8);
    expect(statuses.filter((e) => e.t === "tester.status" && e.status === "running")).toHaveLength(8);
    expect(statuses.filter((e) => e.t === "tester.status" && e.status === "through")).toHaveLength(8);
  });

  test("two waves finished, the second with nothing new and nothing hidden", () => {
    const waves = events.filter((e) => e.t === "wave.finished");
    expect(waves).toHaveLength(2);
    const second = waves[1];
    if (second.t === "wave.finished") {
      expect(second.wave).toBe(2);
      expect(second.newProblems).toBe(0);
      expect(second.hiddenEstimate).toBe(0);
    }
  });

  test("frames, screens, edges and the problem all show up", () => {
    const frames = events.filter((e) => e.t === "tester.frame");
    expect(frames.length).toBeGreaterThanOrEqual(24); // 8 testers, 3 steps each
    for (const e of frames) {
      if (e.t !== "tester.frame") continue;
      expect(e.capture.src).toMatch(new RegExp(`^/api/runs/${handle.id}/captures/[a-z0-9-]+\\.png$`));
      expect(e.capture.src2x).toBe(e.capture.src);
      expect(e.capture.width).toBeGreaterThan(0);
      expect(typeof e.thought).toBe("string");
    }
    const screens = events.filter((e) => e.t === "screen.seen");
    expect(screens).toHaveLength(3); // home, lessons, lesson one
    const home = screens.find((e) => e.t === "screen.seen" && e.screen.depth === 0);
    expect(home).toBeDefined();
    const depths = screens.filter((e) => e.t === "screen.seen").map((e) => (e.t === "screen.seen" ? e.screen.depth : -1));
    expect(depths).toEqual(expect.arrayContaining([0, 1, 2]));
    expect(events.filter((e) => e.t === "edge.walked").length).toBeGreaterThanOrEqual(8);
  });

  test("the problem lands as a finding with annotations and a merge per tester", () => {
    const upserts = events.filter((e) => e.t === "problem.upsert");
    expect(upserts.length).toBeGreaterThanOrEqual(8); // one add plus every merge
    const finalFinding = handle.findings.list[0];
    expect(finalFinding.index).toBe(1);
    // The title comes from whichever parallel tester reported first, so only
    // its shape is stable.
    expect(finalFinding.title).toMatch(/^Hard to find \w+ here$/);
    expect(finalFinding.testerIds).toHaveLength(8);
    expect(finalFinding.severity).toBe("slowed");
    expect(finalFinding.quotes.length).toBeLessThanOrEqual(3);
    expect(finalFinding.selector).toBeTruthy();
    expect(finalFinding.fix.testable).toBe(true);
    expect(finalFinding.annotations.map((a) => a.kind).sort()).toEqual(["box", "note", "tap"]);
    // The finding carries the frame it was reported on, so its box lines up.
    expect(finalFinding.view?.capture.src).toMatch(/\/captures\/[a-z0-9-]+-s\d+\.png$/);
    expect(finalFinding.view?.scrollY).toBeGreaterThanOrEqual(0);
  });

  test("usage counts every fake call and the captures are on disk", () => {
    const usageEvents = events.filter((e) => e.t === "usage");
    expect(usageEvents.length).toBeGreaterThan(10);
    const lastUsage = usageEvents[usageEvents.length - 1];
    if (lastUsage.t === "usage") {
      expect(lastUsage.usage.calls).toBeGreaterThanOrEqual(26); // 2 casts + 24 steps
      expect(lastUsage.usage.models["fake-model"]).toBe(lastUsage.usage.calls);
      expect(lastUsage.usage.failedCalls).toBe(0);
    }
    const capturesDir = path.join(handle.dir, "captures");
    const files = fs.readdirSync(capturesDir).filter((f) => f.endsWith(".png"));
    expect(files.length).toBeGreaterThanOrEqual(10); // casting + 3 screens + frames
    const logFile = path.join(handle.dir, "events.jsonl");
    const lines = fs.readFileSync(logFile, "utf8").trim().split("\n");
    expect(lines.length).toBe(events.length);
  });

  test("no run.failed event ever fired", () => {
    expect(events.some((e) => e.t === "run.failed")).toBe(false);
  });
});
