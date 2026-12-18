import { describe, expect, it } from "vitest";
import { afterSlot } from "./FixCompare";

describe("afterSlot", () => {
  it("asks for a press until a fix is tried", () => {
    expect(afterSlot("idle", false)).toBe("prompt");
  });

  it("shows a loader while the fix is starting, applying, or its shot is still decoding", () => {
    expect(afterSlot("loading", false)).toBe("working");
    expect(afterSlot("applying", false)).toBe("working");
    expect(afterSlot("ready", false)).toBe("working");
  });

  it("shows the fixed copy once its shot is ready", () => {
    expect(afterSlot("ready", true)).toBe("ready");
  });

  it("explains an untried idea and a failed try", () => {
    expect(afterSlot("untestable", false)).toBe("idea");
    expect(afterSlot("error", false)).toBe("error");
  });
});
