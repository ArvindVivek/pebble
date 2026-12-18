import { afterEach, describe, expect, it, vi } from "vitest";
import type { RunEvent } from "@/contracts/run";
import { isPgStore } from "./pg-store";
import { captureUrl, logEnded } from "./store";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isPgStore", () => {
  it("uses the database only on a hosted deployment that has one", () => {
    vi.stubEnv("PEBBLE_STORE", "");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("DATABASE_URL", "postgres-url-placeholder");
    expect(isPgStore()).toBe(false); // a local .env.local with a database stays on disk
    vi.stubEnv("VERCEL", "1");
    expect(isPgStore()).toBe(true);
    vi.stubEnv("DATABASE_URL", "");
    expect(isPgStore()).toBe(false);
  });

  it("lets PEBBLE_STORE force either store", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DATABASE_URL", "postgres-url-placeholder");
    vi.stubEnv("PEBBLE_STORE", "fs");
    expect(isPgStore()).toBe(false);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("PEBBLE_STORE", "pg");
    expect(isPgStore()).toBe(true);
  });
});

describe("logEnded", () => {
  const started = { t: "run.started", at: 0, runId: "r", appUrl: "https://x", maxTesters: 4 } as RunEvent;
  const finished = { t: "run.finished", at: 9 } as RunEvent;
  const applying = { t: "fix.applying", at: 10, findingId: "f1" } as RunEvent;
  const verdict = { t: "fix.verdict", at: 20, findingId: "f1" } as RunEvent;
  const failed = { t: "fix.failed", at: 20, findingId: "f1" } as RunEvent;

  it("is open while the run is going", () => {
    expect(logEnded([started])).toBe(false);
  });

  it("ends when the run finishes with no fix under way", () => {
    expect(logEnded([started, finished])).toBe(true);
  });

  it("stays open while a fix started after the run is unsettled", () => {
    expect(logEnded([started, finished, applying])).toBe(false);
    expect(logEnded([started, finished, applying, verdict])).toBe(true);
    expect(logEnded([started, finished, applying, failed])).toBe(true);
  });
});

describe("captureUrl", () => {
  it("names a .png, the only kind the captures route serves", () => {
    expect(captureUrl("abc", "screen-1")).toBe("/api/runs/abc/captures/screen-1.png");
  });
});
