import { afterEach, describe, expect, test, vi } from "vitest";
import type { NextRequest } from "next/server";
import { POST, runsPerHour } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
});

function post(body: string): Request {
  return new Request("http://localhost/api/runs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
}

describe("runsPerHour", () => {
  test("defaults to 20 when unset or blank", () => {
    vi.stubEnv("PEBBLE_RUNS_PER_HOUR", "");
    delete process.env.PEBBLE_RUNS_PER_HOUR;
    expect(runsPerHour()).toBe(20);
    vi.stubEnv("PEBBLE_RUNS_PER_HOUR", "");
    expect(runsPerHour()).toBe(20);
    vi.stubEnv("PEBBLE_RUNS_PER_HOUR", "   ");
    expect(runsPerHour()).toBe(20);
  });

  test("reads a non-negative number and falls back on nonsense", () => {
    vi.stubEnv("PEBBLE_RUNS_PER_HOUR", "0");
    expect(runsPerHour()).toBe(0);
    vi.stubEnv("PEBBLE_RUNS_PER_HOUR", " 12 ");
    expect(runsPerHour()).toBe(12);
    vi.stubEnv("PEBBLE_RUNS_PER_HOUR", "-3");
    expect(runsPerHour()).toBe(20);
    vi.stubEnv("PEBBLE_RUNS_PER_HOUR", "lots");
    expect(runsPerHour()).toBe(20);
  });
});

describe("POST /api/runs validation", () => {
  test("rejects a body that is not JSON", async () => {
    const response = await POST(post("not json") as unknown as NextRequest);
    expect(response.status).toBe(400);
  });

  test("rejects a body without a url", async () => {
    const response = await POST(post(JSON.stringify({ purpose: "testing" })) as unknown as NextRequest);
    expect(response.status).toBe(400);
  });

  test("refuses private addresses", async () => {
    const response = await POST(
      post(JSON.stringify({ url: "http://localhost:3000/" })) as unknown as NextRequest,
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error?: string };
    expect(body.error).toContain("private");
  });
});
