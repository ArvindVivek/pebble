import { describe, expect, test } from "vitest";
import { Findings, sameProblem, titlesShareHalfWords, type ProblemReport } from "./findings";

const report = (over: Partial<ProblemReport>): ProblemReport => ({
  screenId: "s1",
  title: "Start button is hard to see",
  severity: "slowed",
  testerId: "t1",
  selector: ".start",
  rect: { x: 0.1, y: 0.2, w: 0.3, h: 0.1 },
  pointer: { x: 0.25, y: 0.25 },
  quote: "I am not sure where to click.",
  fixKind: "stand-out",
  fixText: "Make the start control stand out.",
  ...over,
});

describe("title similarity", () => {
  test("titles sharing half their words match", () => {
    expect(titlesShareHalfWords("Start button is hard to see", "Start button hard to find")).toBe(true);
  });
  test("unrelated titles do not match", () => {
    expect(titlesShareHalfWords("Start button is hard to see", "Menu overlaps the footer")).toBe(false);
  });
  test("stopwords do not count toward the half", () => {
    expect(titlesShareHalfWords("Cannot find the search box", "Cannot open the menu panel")).toBe(false);
  });
});

describe("sameProblem", () => {
  test("same screen and selector match", () => {
    expect(sameProblem(report({}), report({ title: "Totally different words", testerId: "t2" }))).toBe(true);
  });
  test("different screens never match", () => {
    expect(sameProblem(report({}), report({ screenId: "s2" }))).toBe(false);
  });
});

describe("Findings.upsert", () => {
  test("keeps the first reporter's frame, which the annotations are drawn on", () => {
    const f = new Findings();
    const cap = (n: string) => ({ src: `/c/${n}.png`, src2x: `/c/${n}.png`, width: 1280, height: 800, device: "desktop" as const });
    const first = { capture: cap("a"), scrollY: 640, situations: ["sunlight" as const] };
    const { finding } = f.upsert(report({ view: first }));
    expect(finding.view).toEqual(first);
    f.upsert(report({ testerId: "t2", view: { capture: cap("b"), scrollY: 0, situations: [] } }));
    expect(f.list).toHaveLength(1);
    expect(f.list[0].view).toEqual(first);
  });

  test("first report creates a 1-indexed finding with annotations", () => {
    const f = new Findings();
    const { finding, isNew } = f.upsert(report({}));
    expect(isNew).toBe(true);
    expect(finding.index).toBe(1);
    expect(finding.testerIds).toEqual(["t1"]);
    expect(finding.quotes).toHaveLength(1);
    expect(finding.fix.testable).toBe(true);
    const kinds = finding.annotations.map((a) => a.kind).sort();
    expect(kinds).toEqual(["box", "note", "tap"]);
    for (const a of finding.annotations) {
      expect(a.rect.x).toBeGreaterThanOrEqual(0);
      expect(a.rect.x + a.rect.w).toBeLessThanOrEqual(1.2);
    }
  });

  test("same selector merges testers and quotes", () => {
    const f = new Findings();
    f.upsert(report({}));
    const { finding, isNew } = f.upsert(report({ testerId: "t2", quote: "This loses me." }));
    expect(isNew).toBe(false);
    expect(f.list).toHaveLength(1);
    expect(finding.testerIds).toEqual(["t1", "t2"]);
    expect(finding.quotes.map((q) => q.testerId)).toEqual(["t1", "t2"]);
  });

  test("overlapping titles merge even without a selector", () => {
    const f = new Findings();
    f.upsert(report({ selector: ".start" }));
    const { isNew } = f.upsert(
      report({ testerId: "t3", selector: undefined, title: "Start button hard to find" }),
    );
    expect(isNew).toBe(false);
    expect(f.list).toHaveLength(1);
  });

  test("same title on another screen stays separate", () => {
    const f = new Findings();
    f.upsert(report({}));
    const { finding, isNew } = f.upsert(report({ screenId: "s2", testerId: "t2" }));
    expect(isNew).toBe(true);
    expect(finding.index).toBe(2);
    expect(f.list).toHaveLength(2);
  });

  test("a stuck report raises the merged severity", () => {
    const f = new Findings();
    f.upsert(report({ severity: "slowed" }));
    const { finding } = f.upsert(report({ testerId: "t2", severity: "stuck" }));
    expect(finding.severity).toBe("stuck");
  });

  test("at most 3 quotes are kept", () => {
    const f = new Findings();
    f.upsert(report({}));
    for (const t of ["t2", "t3", "t4", "t5"]) {
      f.upsert(report({ testerId: t, selector: undefined, title: "Start button is hard to see" }));
    }
    expect(f.list[0].quotes).toHaveLength(3);
    expect(f.list[0].testerIds).toHaveLength(5);
  });

  test("untestable fix kinds are marked", () => {
    const f = new Findings();
    const { finding } = f.upsert(report({ fixKind: "ask", fixText: "Ask what the field wants." }));
    expect(finding.fix.testable).toBe(false);
  });

  test("add and change need the words to put on the page before they can be tried", () => {
    const f = new Findings();
    const { finding: bare } = f.upsert(report({ fixKind: "add", fixText: "Add a help link." }));
    expect(bare.fix.testable).toBe(false);
    const g = new Findings();
    const { finding: add } = g.upsert(report({ fixKind: "add", fixText: "Say the class size.", replacementText: "Up to 6 kids per class" }));
    expect(add.fix.testable).toBe(true);
    const h = new Findings();
    const { finding: change } = h.upsert(report({ fixKind: "change", fixText: "Name the time zone.", replacementText: "Your time zone" }));
    expect(change.fix.testable).toBe(true);
  });

  test("a fix with no element to change is untestable until a report brings one", () => {
    const f = new Findings();
    const { finding } = f.upsert(report({ selector: undefined, rect: undefined, fixKind: "reword", replacementText: "Beginner" }));
    expect(finding.fix.testable).toBe(false);
    f.upsert(report({ testerId: "t2", selector: ".start", fixKind: "reword" }));
    expect(finding.fix.testable).toBe(true);
    expect(finding.selector).toBe(".start");
  });

  test("a reword fix becomes testable when a later quote supplies the target phrase", () => {
    const f = new Findings();
    const first = f.upsert(
      report({
        selector: undefined,
        fixKind: "reword",
        fixText: "Replace 'ELO-gated' with a plain phrase.",
        quote: "I do not understand this.",
      }),
    );
    expect(first.finding.fix.testable).toBe(false);
    f.upsert(
      report({
        testerId: "t2",
        selector: undefined,
        fixKind: "reword",
        quote: "Join an ELO-gated cohort today.",
      }),
    );
    expect(first.finding.fix.testable).toBe(true);
  });

  test("finder counts feed the Chao1 estimate", () => {
    const f = new Findings();
    f.upsert(report({ screenId: "s1", title: "A", selector: ".a" }));
    f.upsert(report({ screenId: "s2", title: "B", selector: ".b" }));
    f.upsert(report({ screenId: "s2", title: "B again", selector: ".b", testerId: "t2" }));
    expect(f.finderCounts().sort()).toEqual([1, 2]);
  });
});
