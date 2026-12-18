import { describe, expect, it } from "vitest";
import type { Finding } from "@/contracts/run";
import { rewordTarget } from "./fix-script";

const finding = (text: string, quote: string): Pick<Finding, "fix" | "quotes"> => ({
  fix: {
    kind: "reword",
    text,
    testable: false,
    replacementText: "a small group matched to your skill level",
  },
  quotes: [{ testerId: "t", text: quote }],
});

describe("rewordTarget", () => {
  it("finds a single-quoted phrase in the tester quote", () => {
    const f = finding(
      "Replace 'ELO-gated cohort' with a plain phrase like 'a small group at your level', and explain rating terms the first time they appear.",
      "Join an ELO-gated cohort today.",
    );
    expect(rewordTarget(f)).toBe("ELO-gated cohort");
  });

  it("handles double quotes", () => {
    const f = finding('Replace "ELO-gated cohort" with plain words.', "Join an ELO-gated cohort today.");
    expect(rewordTarget(f)).toBe("ELO-gated cohort");
  });

  it("handles curly quotes", () => {
    const f = finding("Replace “ELO-gated cohort” with plain words.", "Join an ELO-gated cohort today.");
    expect(rewordTarget(f)).toBe("ELO-gated cohort");
  });

  it("returns undefined when the quoted phrase is not in any tester quote", () => {
    const f = finding("Replace 'some other phrase' with plain words.", "Join an ELO-gated cohort today.");
    expect(rewordTarget(f)).toBeUndefined();
  });

  it("returns the phrase with the quote's casing", () => {
    const f = finding("Replace 'elo-gated cohort' with plain words.", "Join an ELO-GATED COHORT today.");
    expect(rewordTarget(f)).toBe("ELO-GATED COHORT");
  });
});
