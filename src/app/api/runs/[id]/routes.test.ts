import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { NextRequest } from "next/server";

const store = vi.hoisted(() => ({
  loadRun: vi.fn(),
  flush: vi.fn(async () => {}),
  requestStop: vi.fn(),
  readCapture: vi.fn(),
  subscribe: vi.fn(() => () => {}),
  isEnded: vi.fn(() => false),
  logEnded: vi.fn(() => false),
  demoEvents: vi.fn(() => []),
}));
vi.mock("@/engine/store", () => store);

const fixEngine = vi.hoisted(() => ({ applyFix: vi.fn(async () => {}) }));
vi.mock("@/engine/fix", () => fixEngine);

vi.mock("next/server", () => ({
  after: (task: () => unknown) => {
    void task();
  },
}));

import { GET as getCapture } from "./captures/[file]/route";
import { GET as getEvents } from "./events/route";
import { POST as postFix } from "./fix/route";
import { POST as postStop } from "./stop/route";

function params<T>(value: T): Promise<T> {
  return Promise.resolve(value);
}

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("PEBBLE_STORE", "fs");
  for (const fn of Object.values(store)) fn.mockClear();
  store.flush.mockResolvedValue(undefined);
  store.subscribe.mockReturnValue(() => {});
  store.isEnded.mockReturnValue(false);
  store.logEnded.mockReturnValue(false);
  store.demoEvents.mockReturnValue([]);
  fixEngine.applyFix.mockClear();
  fixEngine.applyFix.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET captures", () => {
  test("serves a valid capture as an immutable png", async () => {
    store.readCapture.mockResolvedValue(Buffer.from([1, 2, 3]));
    const response = await getCapture(new Request("http://localhost/x"), {
      params: params({ id: "r1", file: "screen-abc.png" }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(Array.from(new Uint8Array(await response.arrayBuffer()))).toEqual([1, 2, 3]);
    expect(store.readCapture).toHaveBeenCalledWith("r1", "screen-abc");
  });

  test("refuses a bad run id before touching the store", async () => {
    for (const id of ["..", "a/b", "r1..", "R1"]) {
      const response = await getCapture(new Request("http://localhost/x"), {
        params: params({ id, file: "screen-abc.png" }),
      });
      expect(response.status, id).toBe(404);
    }
    expect(store.readCapture).not.toHaveBeenCalled();
  });

  test("refuses a bad file name", async () => {
    for (const file of ["../x.png", "screen.png.png", "Screen.png", "screen"]) {
      const response = await getCapture(new Request("http://localhost/x"), {
        params: params({ id: "r1", file }),
      });
      expect(response.status, file).toBe(404);
    }
    expect(store.readCapture).not.toHaveBeenCalled();
  });
});

describe("POST fix", () => {
  function handle(overrides: Record<string, unknown> = {}) {
    return {
      id: "r1",
      active: false,
      finished: true,
      failed: false,
      fixRunning: false,
      findings: { byId: (id: string) => (id === "f1" ? { id: "f1" } : undefined) },
      ...overrides,
    };
  }

  test("starts a fix and clears active afterwards when the run had finished", async () => {
    const h = handle();
    store.loadRun.mockResolvedValue(h);
    const response = await postFix(jsonRequest("http://localhost/api/runs/r1/fix", { findingId: "f1" }), {
      params: params({ id: "r1" }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(fixEngine.applyFix).toHaveBeenCalledWith(h, "f1");
    await new Promise((r) => setTimeout(r, 0));
    expect(h.active).toBe(false);
  });

  test("leaves active on while the run itself is still going", async () => {
    const h = handle({ active: true, finished: false });
    store.loadRun.mockResolvedValue(h);
    const response = await postFix(jsonRequest("http://localhost/api/runs/r1/fix", { findingId: "f1" }), {
      params: params({ id: "r1" }),
    });
    expect(response.status).toBe(200);
    await new Promise((r) => setTimeout(r, 0));
    expect(h.active).toBe(true);
  });

  test("says so when another fix is running instead of silently pretending", async () => {
    store.loadRun.mockResolvedValue(handle({ fixRunning: true }));
    const response = await postFix(jsonRequest("http://localhost/api/runs/r1/fix", { findingId: "f1" }), {
      params: params({ id: "r1" }),
    });
    expect(response.status).toBe(409);
    expect(fixEngine.applyFix).not.toHaveBeenCalled();
  });

  test("returns 404 for unknown runs, unknown problems and bad ids", async () => {
    store.loadRun.mockResolvedValue(undefined);
    expect(
      (
        await postFix(jsonRequest("http://localhost/api/runs/r1/fix", { findingId: "f1" }), {
          params: params({ id: "r1" }),
        })
      ).status,
    ).toBe(404);

    store.loadRun.mockResolvedValue(handle());
    expect(
      (
        await postFix(jsonRequest("http://localhost/api/runs/r1/fix", { findingId: "nope" }), {
          params: params({ id: "r1" }),
        })
      ).status,
    ).toBe(404);

    store.loadRun.mockClear();
    expect(
      (
        await postFix(jsonRequest("http://localhost/api/runs/../fix", { findingId: "f1" }), {
          params: params({ id: "../fix" }),
        })
      ).status,
    ).toBe(404);
    expect(store.loadRun).not.toHaveBeenCalled();
  });
});

describe("POST stop", () => {
  test("returns 404 for a run that does not exist", async () => {
    store.loadRun.mockResolvedValue(undefined);
    const response = await postStop(new Request("http://localhost/x", { method: "POST" }), {
      params: params({ id: "r1" }),
    });
    expect(response.status).toBe(404);
    expect(store.requestStop).not.toHaveBeenCalled();
  });

  test("stops an existing run", async () => {
    store.loadRun.mockResolvedValue({ id: "r1" });
    store.requestStop.mockResolvedValue(true);
    const response = await postStop(new Request("http://localhost/x", { method: "POST" }), {
      params: params({ id: "r1" }),
    });
    expect(response.status).toBe(200);
    expect(store.requestStop).toHaveBeenCalledWith("r1");
  });

  test("keeps demo as a harmless ok and refuses a bad id", async () => {
    expect(
      (
        await postStop(new Request("http://localhost/x", { method: "POST" }), {
          params: params({ id: "demo" }),
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await postStop(new Request("http://localhost/x", { method: "POST" }), {
          params: params({ id: "../x" }),
        })
      ).status,
    ).toBe(404);
    expect(store.loadRun).not.toHaveBeenCalled();
  });
});

describe("GET events", () => {
  function handle(overrides: Record<string, unknown> = {}) {
    return {
      id: "r1",
      active: true,
      finished: false,
      failed: false,
      fixRunning: false,
      events: [],
      subscribers: new Set(),
      ...overrides,
    };
  }

  function eventsRequest(): NextRequest {
    return new Request("http://localhost/api/runs/r1/events") as unknown as NextRequest;
  }

  test("rejects a bad run id before loading it", async () => {
    const response = await getEvents(eventsRequest(), { params: params({ id: "../x" }) });
    expect(response.status).toBe(404);
    expect(store.loadRun).not.toHaveBeenCalled();
  });

  test("ends a local run whose process is gone instead of streaming forever", async () => {
    store.loadRun.mockResolvedValue(handle({ active: false }));
    const response = await getEvents(eventsRequest(), { params: params({ id: "r1" }) });
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).toContain("event: end");
  });

  test("unsubscribes and clears the heartbeat when the client cancels", async () => {
    store.loadRun.mockResolvedValue(handle());
    const unsubscribe = vi.fn();
    store.subscribe.mockReturnValue(unsubscribe);
    const clearSpy = vi.spyOn(globalThis, "clearInterval");
    const response = await getEvents(eventsRequest(), { params: params({ id: "r1" }) });
    const reader = response.body!.getReader();
    await reader.cancel();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });
});
