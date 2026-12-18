import { describe, expect, it } from "vitest";
import { FAKE_MODEL_NAME, fakeReply } from "./fake-model";

const GOAL = "Get started with Chess school and reach the main task";

function stepPrompt(step: number, elements: string[], goal = GOAL) {
  return {
    system: "You are one real person using a website in a real browser, one step at a time.",
    parts: [
      [
        `Step ${step} of 12.`,
        `Goal: ${goal}`,
        "Elements on screen:",
        ...elements,
        "What is your next step?",
      ].join("\n"),
      { png: Buffer.from([]) },
    ],
  };
}

function castingPrompt(wave: number, flagged: string[], problems: string[] = []) {
  const checks = ["phone-layout", "unexplained-words", "page-weight", "tab-reach", "contrast"];
  return {
    system: "",
    parts: [
      [
        `Wave ${wave}.`,
        "Page title: Chess school",
        ...checks.map((c) => `check: ${c} ${flagged.includes(c) ? "flagged" : "ok"}`),
        ...problems.map((p) => `problem: ${p}`),
      ].join("\n"),
    ],
  };
}

const ELEMENTS = ['1. link "Home"', '2. link "Chess lessons"', '3. link "Get started"'];

describe("fake tester step", () => {
  it("clicks toward the goal on step 1, reports a problem on step 2 and finishes on step 3", () => {
    const first = fakeReply("tester-step", stepPrompt(1, ELEMENTS)) as {
      action: { kind: string; target?: number };
      expect: string;
    };
    expect(first.action.kind).toBe("click");
    expect(first.action.target).toBeGreaterThanOrEqual(1);
    expect(first.action.target).toBeLessThanOrEqual(ELEMENTS.length);

    const second = fakeReply("tester-step", stepPrompt(2, ELEMENTS)) as {
      problem?: { severity: string; fixKind: string; title: string };
    };
    expect(second.problem).toMatchObject({ severity: "slowed", fixKind: "stand-out" });

    const third = fakeReply("tester-step", stepPrompt(3, ELEMENTS)) as {
      action: { kind: string };
      expect: string;
    };
    expect(third.action).toEqual({ kind: "done" });
    expect(third.expect).toBe("stays here");
  });

  it("leaves an empty page and says why", () => {
    const empty = fakeReply("tester-step", stepPrompt(1, [])) as {
      action: { kind: string };
      problem: { severity: string };
    };
    expect(empty.action).toEqual({ kind: "leave" });
    expect(empty.problem.severity).toBe("stuck");
  });

  it("gives the same answer twice for the same prompt", () => {
    const prompt = stepPrompt(2, ELEMENTS);
    expect(fakeReply("tester-step", prompt)).toEqual(fakeReply("tester-step", prompt));
  });
});

describe("fake casting wave", () => {
  it("casts four testers, one unhindered, and shapes the rest by the flagged checks", () => {
    const reply = fakeReply("casting-wave", castingPrompt(1, ["phone-layout"])) as {
      testers: { role: string; goal: string; situations: string[]; castReason: string }[];
    };
    expect(reply.testers).toHaveLength(4);
    expect(
      reply.testers.some((t) => t.situations.every((s) => s === "knows" || s === "new")),
    ).toBe(true);
    expect(reply.testers[1].situations).toContain("phone");
    for (const t of reply.testers) {
      expect(t.goal).toContain("Chess school");
      expect(t.castReason.length).toBeGreaterThan(4);
    }
  });

  it("cites a found problem in the second wave's cast reasons", () => {
    const reply = fakeReply(
      "casting-wave",
      castingPrompt(2, ["phone-layout"], ["Hard to find chess here (stuck)"]),
    ) as { testers: { castReason: string }[] };
    expect(reply.testers[0].castReason).toBe("Close to the problem: Hard to find chess here");
  });
});

describe("unknown schemas", () => {
  it("get an empty object and the fake model has a stable name", () => {
    expect(fakeReply("something-else", { system: "", parts: [] })).toEqual({});
    expect(FAKE_MODEL_NAME).toBe("fake-model");
  });
});
