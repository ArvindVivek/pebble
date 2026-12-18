import { describe, expect, test } from "vitest";
import type { Tester } from "@/contracts/run";
import {
  decideOutcome,
  isBrowserCrash,
  seedFor,
  StepAnswerSchema,
  systemPrompt,
  whatHappened,
  type Expect,
} from "./tester";

describe("the outcome rules", () => {
  test("done is through on a clean visit", () => {
    expect(decideOutcome("done", 0, 3)).toBe("through");
  });
  test("done with two surprises is slowed, not through", () => {
    expect(decideOutcome("done", 2, 4)).toBe("slowed");
  });
  test("done after more than 8 steps is slowed", () => {
    expect(decideOutcome("done", 0, 9)).toBe("slowed");
    expect(decideOutcome("done", 1, 8)).toBe("through");
  });
  test("leave is stuck", () => {
    expect(decideOutcome("leave", 0, 2)).toBe("stuck");
  });
  test("three surprises end stuck", () => {
    expect(decideOutcome("surprises", 3, 4)).toBe("stuck");
  });
  test("three repeats of one action end stuck", () => {
    expect(decideOutcome("repeats", 0, 3)).toBe("stuck");
  });
  test("running out of steps is stuck", () => {
    expect(decideOutcome("steps", 0, 12)).toBe("stuck");
  });
  test("a visit cut short by Stop is slowed", () => {
    expect(decideOutcome("stop", 0, 5)).toBe("slowed");
  });
});

const snap = (over: Partial<{ loc: string; text: string; inputs: number; dialogs: number }>) => ({
  loc: "http://app.test/home",
  text: "Welcome to the app",
  inputs: 0,
  dialogs: 0,
  ...over,
});

describe("what actually happened", () => {
  const happened = (before: Parameters<typeof whatHappened>[0], after: Parameters<typeof whatHappened>[1]): Expect =>
    whatHappened(before, after);

  test("a new address is a new page", () => {
    expect(happened(snap({}), snap({ loc: "http://app.test/lessons" }))).toBe("new page");
  });
  test("the same address is not a new page", () => {
    // Snapshots carry origin plus path only, so a query string alone stays here.
    expect(happened(snap({}), snap({}))).toBe("stays here");
  });
  test("a new field asks for input", () => {
    expect(happened(snap({}), snap({ inputs: 2 }))).toBe("asks for input");
  });
  test("a dialog asks for input", () => {
    expect(happened(snap({}), snap({ dialogs: 1 }))).toBe("asks for input");
  });
  test("changed visible text is new content", () => {
    expect(happened(snap({}), snap({ text: "The menu is open now" }))).toBe("new content");
  });
  test("nothing observable means stays here", () => {
    expect(happened(snap({}), snap({}))).toBe("stays here");
  });
});

describe("isBrowserCrash", () => {
  test("a Playwright timeout ends one visit, not the run", () => {
    const timeout = new Error("page.screenshot: Timeout 30000ms exceeded.");
    timeout.name = "TimeoutError";
    expect(isBrowserCrash(timeout)).toBe(true);
  });
  test("a closed browser counts", () => {
    expect(isBrowserCrash(new Error("Target page, context or browser has been closed"))).toBe(true);
  });
  test("an ordinary bug does not", () => {
    expect(isBrowserCrash(new Error("cannot read properties of undefined"))).toBe(false);
  });
});

describe("the tester card", () => {
  const tester: Tester = {
    id: "w1-1",
    seed: "abc12345",
    role: "Busy parent",
    goal: "Find a lesson for a child",
    situations: ["phone", "sunlight"],
    wave: 1,
    castReason: "No phone layout",
  };

  test("systemPrompt carries the role, goal and situation notes", () => {
    const prompt = systemPrompt(tester);
    expect(prompt).toContain("Role: Busy parent");
    expect(prompt).toContain("Goal: Find a lesson for a child");
    expect(prompt).toContain("Situations: phone, sunlight");
    expect(prompt).toContain("on a phone: the screen is small");
    expect(prompt).toContain("in bright sunlight: the screen is washed out");
  });

  test("systemPrompt is byte-identical across steps for the same tester", () => {
    expect(systemPrompt(tester)).toBe(systemPrompt({ ...tester }));
  });

  test("seedFor is a stable 8-character hex seed derived from the role", () => {
    expect(seedFor("Parent")).toMatch(/^[a-f0-9]{8}$/);
    expect(seedFor("Parent")).toBe(seedFor("Parent"));
    expect(seedFor("Parent")).not.toBe(seedFor("Teacher"));
  });
});

describe("StepAnswerSchema", () => {
  const valid = {
    saw: ["a button"],
    expect: "new page",
    action: { kind: "click", target: 1 },
    thought: "I will tap the button.",
  };

  test("accepts a well-formed step answer", () => {
    expect(StepAnswerSchema.safeParse(valid).success).toBe(true);
  });

  test("rejects out-of-range targets and unknown actions", () => {
    expect(StepAnswerSchema.safeParse({ ...valid, action: { kind: "click", target: 0 } }).success).toBe(false);
    expect(StepAnswerSchema.safeParse({ ...valid, action: { kind: "click", target: 61 } }).success).toBe(false);
    expect(StepAnswerSchema.safeParse({ ...valid, action: { kind: "jump" } }).success).toBe(false);
  });

  test("rejects an over-long thought and a too-short problem title", () => {
    expect(StepAnswerSchema.safeParse({ ...valid, thought: "x".repeat(161) }).success).toBe(false);
    const problem = { title: "Hi", severity: "slowed", quote: "ok", fixKind: "ask", fixText: "Explain it" };
    expect(StepAnswerSchema.safeParse({ ...valid, problem }).success).toBe(false);
  });
});
