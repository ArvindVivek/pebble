import { describe, expect, test } from "vitest";
import { decideOutcome, isBrowserCrash, whatHappened, type Expect } from "./tester";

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
