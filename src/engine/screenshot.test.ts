import type { Page } from "playwright";
import { describe, expect, test, vi } from "vitest";
import { screenshotPng } from "./browser";

function fakePage(screenshot: (opts?: unknown) => Promise<unknown>): Page {
  return { screenshot } as unknown as Page;
}

describe("screenshotPng", () => {
  test("returns the first 2x shot when it succeeds", async () => {
    const png = Buffer.from("crisp");
    const screenshot = vi.fn().mockResolvedValue(png);
    const result = await screenshotPng(fakePage(screenshot));

    expect(result).toBe(png);
    expect(screenshot).toHaveBeenCalledTimes(1);
    expect(screenshot).toHaveBeenCalledWith({ type: "png", timeout: 6_000 });
  });

  test("falls back to a 1x shot with animations paused on timeout", async () => {
    const timeout = new Error("timed out");
    timeout.name = "TimeoutError";
    const fallback = Buffer.from("cheap");
    const screenshot = vi
      .fn()
      .mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce(fallback);
    const result = await screenshotPng(fakePage(screenshot));

    expect(result).toBe(fallback);
    expect(screenshot).toHaveBeenCalledTimes(2);
    expect(screenshot).toHaveBeenNthCalledWith(2, {
      type: "png",
      timeout: 12_000,
      scale: "css",
      animations: "disabled",
    });
  });

  test("rethrows a non-timeout error without a second shot", async () => {
    const boom = new Error("page crashed");
    const screenshot = vi.fn().mockRejectedValue(boom);

    await expect(screenshotPng(fakePage(screenshot))).rejects.toBe(boom);
    expect(screenshot).toHaveBeenCalledTimes(1);
  });
});
