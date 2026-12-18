import { describe, expect, it } from "vitest";
import { fitToSchema, parseReply, trimAtWord, trimToFit } from "./model";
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

  it("ignores item issues for entries an earlier array trim already dropped", () => {
    const value = { saw: ["a".repeat(100), "b".repeat(100)] };
    const issues = [
      { code: "too_big", origin: "array", path: ["saw"], maximum: 1, inclusive: true, input: value.saw },
      { code: "too_big", origin: "string", path: ["saw", 1], maximum: 80, inclusive: true, input: value.saw[1] },
    ] as unknown as Parameters<typeof trimToFit>[1];
    const repaired = trimToFit(value, issues) as { saw: string[] } | null;
    expect(repaired).not.toBeNull();
    expect(repaired?.saw).toHaveLength(1);
  });

  it("refuses replies with any issue trimming cannot fix", () => {
    const reply = { ...base, thought: "x".repeat(200), expect: "maybe" };
    expect(trimToFit(reply, issuesOf(reply))).toBeNull();
    expect(fitToSchema(StepAnswerSchema, reply).success).toBe(false);
    expect(trimToFit(base, [])).toBeNull();
  });
});

describe("parseReply", () => {
  it("reads plain, fenced, wrapped and reasoning-prefixed JSON", () => {
    expect(parseReply('{"a":1}')).toEqual({ a: 1 });
    expect(parseReply('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseReply('Here is my answer: {"a":{"b":2}} Hope that helps.')).toEqual({ a: { b: 2 } });
    expect(parseReply('<think>I should click {maybe}</think>{"a":1}')).toEqual({ a: 1 });
  });

  it("returns undefined when there is no object to read", () => {
    expect(parseReply("I will click the button.")).toBeUndefined();
    expect(parseReply('{"a":')).toBeUndefined();
  });
});

describe("trimAtWord", () => {
  it("cuts at the last whole word and drops a trailing dash", () => {
    const role = "Parent booking a free trial on their phone for their 8-year-old son";
    const out = trimAtWord(role, 60);
    expect(out).toBe("Parent booking a free trial on their phone for their");
    expect(out.length).toBeLessThanOrEqual(60);
  });
  it("leaves short text alone and hard-cuts text with no spaces", () => {
    expect(trimAtWord("short", 60)).toBe("short");
    expect(trimAtWord("x".repeat(80), 60)).toHaveLength(60);
  });
});
