import { describe, expect, test } from "vitest";
import { chao1, stopReason, clampMaxTesters, DEFAULT_MAX_TESTERS, HARD_CAP_TESTERS } from "./run";

describe("chao1", () => {
  test("uses f1 squared over 2 f2 when two problems were found twice", () => {
    // S=3, f1=2, f2=1 -> 3 + 4/2 = 5, so 2 problems are likely still hidden.
    expect(chao1([1, 1, 2])).toEqual({ chao1: 5, hiddenEstimate: 2 });
  });

  test("uses the f1(f1-1)/2 form when f2 is 0", () => {
    // S=3, f1=3 -> 3 + 3 = 6, 3 hidden.
    expect(chao1([1, 1, 1])).toEqual({ chao1: 6, hiddenEstimate: 3 });
  });

  test("a single problem found by one tester has no rare correction left", () => {
    expect(chao1([1])).toEqual({ chao1: 1, hiddenEstimate: 0 });
  });

  test("problems found by many testers suggest nothing hidden", () => {
    expect(chao1([2, 2, 5])).toEqual({ chao1: 3, hiddenEstimate: 0 });
  });

  test("no problems found means nothing to estimate", () => {
    expect(chao1([])).toEqual({ chao1: 0, hiddenEstimate: 0 });
  });
});

describe("the stop rule", () => {
  const base = { wave: 2, hiddenEstimate: 3, testers: 4, maxTesters: 8, stopRequested: false };

  test("a healthy estimate keeps casting", () => {
    expect(stopReason(base)).toBeNull();
  });

  test("under one hidden problem stops, but only from wave 2 on", () => {
    expect(stopReason({ ...base, hiddenEstimate: 0.5 })).toBe("Likely found most problems");
    expect(stopReason({ ...base, wave: 1, hiddenEstimate: 0 })).toBeNull();
  });

  test("reaching the tester budget stops", () => {
    expect(stopReason({ ...base, testers: 8, maxTesters: 8 })).toBe("Reached 8 testers");
  });

  test("Stop pressed wins over everything", () => {
    expect(stopReason({ ...base, stopRequested: true })).toBe("Stopped");
    expect(stopReason({ ...base, stopRequested: true, hiddenEstimate: 0 })).toBe("Stopped");
  });

  test("hidden problems beat the tester budget when both fire", () => {
    expect(stopReason({ ...base, testers: 8, maxTesters: 8, hiddenEstimate: 0 })).toBe(
      "Likely found most problems",
    );
  });
});

describe("the tester budget", () => {
  test("defaults to 8", () => {
    expect(clampMaxTesters(undefined)).toBe(DEFAULT_MAX_TESTERS);
    expect(DEFAULT_MAX_TESTERS).toBe(8);
  });
  test("clamps into 1..40", () => {
    expect(clampMaxTesters(0)).toBe(1);
    expect(clampMaxTesters(-5)).toBe(1);
    expect(clampMaxTesters(99)).toBe(HARD_CAP_TESTERS);
    expect(clampMaxTesters(12)).toBe(12);
  });
});
