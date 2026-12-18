import { describe, expect, it } from "vitest";
import { streamDemoEvents } from "./replay";

describe("streamDemoEvents", () => {
  it("sends the whole recorded run at once when asked for instant", async () => {
    const chunks: string[] = [];
    const started = Date.now();
    const found = await streamDemoEvents((c) => chunks.push(c), new AbortController().signal, true);
    expect(found).toBe(true);
    const events = chunks.filter((c) => c.startsWith("data: {\"t\""));
    expect(events.some((c) => c.includes('"t":"run.finished"'))).toBe(true);
    expect(events.some((c) => c.includes('"t":"problem.upsert"'))).toBe(true);
    expect(chunks.at(-1)).toContain("event: end");
    // The recorded pace is minutes long; instant must not wait on it.
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("stops without sending events when the request is already aborted", async () => {
    const chunks: string[] = [];
    const abort = new AbortController();
    abort.abort();
    const started = Date.now();
    const found = await streamDemoEvents((c) => chunks.push(c), abort.signal, false);
    expect(found).toBe(true);
    expect(chunks.some((c) => c.startsWith("data:"))).toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
