import { describe, expect, it } from "vitest";
import { SAMPLE_EVENTS, sampleFixEvents } from "./sample-run";
import { applyEvent, newProblemsInWave, reduceRun, sortedFindings } from "./run-state";

describe("sample run", () => {
  const state = reduceRun(SAMPLE_EVENTS);

  it("is in time order and finishes", () => {
    const times = SAMPLE_EVENTS.map((e) => e.at);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(state.phase).toBe("done");
  });

  it("ends with stats that match the testers, screens and problems it shows", () => {
    expect(state.stats).toEqual({ testers: 8, screens: 5, problems: 4, through: 2, slowed: 1, stuck: 5 });
    const testers = Object.values(state.testers);
    expect(testers).toHaveLength(8);
    expect(testers.filter((t) => t.status === "through")).toHaveLength(2);
    expect(testers.filter((t) => t.status === "slowed")).toHaveLength(1);
    expect(testers.filter((t) => t.status === "stuck")).toHaveLength(5);
    expect(state.screenOrder).toHaveLength(5);
    expect(sortedFindings(state).map((f) => f.index)).toEqual([1, 2, 3, 4]);
  });

  it("attributes new problems to the waves the wave.finished events report", () => {
    expect(newProblemsInWave(state, 1)).toBe(3);
    expect(newProblemsInWave(state, 2)).toBe(1);
    expect(state.waves.map((w) => w.newProblems)).toEqual([3, 1]);
  });

  it("only offers a fix for the testable problem, and it ends helped", () => {
    expect(sampleFixEvents("f1")).toEqual([]);
    expect(sampleFixEvents("f3")).toEqual([]);
    expect(state.fixes.f2.state).toBe("idle");
    const after = sampleFixEvents("f2").reduce(applyEvent, state);
    expect(after.fixes.f2.state).toBe("ready");
    expect(after.fixes.f2.after?.src).toContain("lesson-2-fixed");
    expect(after.fixes.f2.retests).toHaveLength(4);
    expect(after.fixes.f2).toMatchObject({ verdict: "helped", through: 3, total: 4 });
  });
});
