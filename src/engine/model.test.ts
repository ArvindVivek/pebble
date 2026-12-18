import { describe, expect, it } from "vitest";
import { fitToSchema, trimToFit } from "./model";
import { StepAnswerSchema } from "./tester";

const base = {
  saw: ["A heading"],
  expect: "new page",
  action: { kind: "click", target: 3 },
  thought: "The pricing link looks right.",
};

function issuesOf(value: unknown) {
  const r = StepAnswerSchema.safeParse(value);
  return r.success ? [] : r.error.issues;
}

describe("fitToSchema and trimToFit", () => {
  it("trims over-long strings, nested ones too, and over-long arrays", () => {
    const reply = {
      ...base,
      thought: "x".repeat(200),
      saw: Array.from({ length: 9 }, (_, i) => `item ${i} ${"y".repeat(100)}`),
      problem: {
        title: "t".repeat(90),
        severity: "slowed",
        quote: "the button",
        fixKind: "reword",
        fixText: "Say what the button does.",
      },
    };
    const result = fitToSchema(StepAnswerSchema, reply);
    if (!result.success) throw result.error;
    const parsed = result.data;
    expect(parsed.thought).toHaveLength(160);
    expect(parsed.problem?.title).toHaveLength(60);
    expect(parsed.saw.length).toBeLessThanOrEqual(6);
  });

  it("leaves the original reply untouched", () => {
    const reply = { ...base, thought: "x".repeat(200) };
    trimToFit(reply, issuesOf(reply));
    expect(reply.thought).toHaveLength(200);
  });

  it("refuses replies with any issue trimming cannot fix", () => {
    const reply = { ...base, thought: "x".repeat(200), expect: "maybe" };
    expect(trimToFit(reply, issuesOf(reply))).toBeNull();
    expect(fitToSchema(StepAnswerSchema, reply).success).toBe(false);
    expect(trimToFit(base, [])).toBeNull();
  });
});
