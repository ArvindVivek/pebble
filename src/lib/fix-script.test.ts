import { describe, expect, it } from "vitest";
import type { Finding } from "@/contracts/run";
import { fixInitScript, rewordTarget } from "./fix-script";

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

interface FakeNode { nodeValue: string | null }

function fakeDocument(texts: string[], onQuery?: (sel: string) => unknown) {
  const nodes: FakeNode[] = texts.map((text) => ({ nodeValue: text }));
  return {
    nodes,
    readyState: "complete",
    body: {},
    documentElement: {},
    createTreeWalker: () => {
      let i = 0;
      return { nextNode: () => nodes[i++] ?? null };
    },
    querySelector: (sel: string) => {
      if (!sel) throw new SyntaxError("empty selector");
      return onQuery ? onQuery(sel) : null;
    },
  };
}

/** Run an injected script against a tiny fake DOM, like the page would. */
function runInjected(script: string, document: unknown) {
  const Observer = class { observe() {} disconnect() {} };
  return new Function("document", "NodeFilter", "MutationObserver", script)(
    document,
    { SHOW_TEXT: 4 },
    Observer,
  );
}

describe("fixInitScript", () => {
  it("remove hides the selector and stand-out styles it", () => {
    const remove = fixInitScript({ selector: "#cta", fix: { kind: "remove", text: "x", testable: true } } as Finding);
    expect(remove).toContain("#cta { display: none !important; }");
    const standOut = fixInitScript({ selector: "#cta", fix: { kind: "stand-out", text: "x", testable: true } } as Finding);
    expect(standOut).toContain("background: #8C9BFF !important");
    expect(standOut).toContain("opacity: 1 !important");
    const other = fixInitScript({ selector: "#cta", fix: { kind: "change", text: "x", testable: false } } as Finding);
    expect(other).toBe("");
  });

  it("reword with no selector and no quoted target does not throw on the page", () => {
    const script = fixInitScript({
      quotes: [],
      fix: { kind: "reword", text: "Use plainer words", testable: true, replacementText: "Book a lesson" },
    } as unknown as Finding);
    const doc = fakeDocument([]);
    expect(() => runInjected(script, doc)).not.toThrow();
  });

  it("reword replaces the quoted phrase in body text and leaves the selector alone", () => {
    const script = fixInitScript({
      selector: "#cta",
      quotes: [{ testerId: "t", text: "Join an ELO-gated cohort today." }],
      fix: {
        kind: "reword",
        text: "Replace 'ELO-gated cohort' with plain words.",
        testable: true,
        replacementText: "a small group at your level",
      },
    } as unknown as Finding);
    const doc = fakeDocument(["Join an ELO-gated cohort today.", "No match here."], () => {
      throw new Error("selector should not be used when a quoted target exists");
    });
    runInjected(script, doc);
    expect(doc.nodes.map((n) => n.nodeValue)).toEqual([
      "Join an a small group at your level today.",
      "No match here.",
    ]);
  });

  it("reword falls back to the selector element's text when there is no quoted target", () => {
    const el = { textContent: "Old words" };
    const script = fixInitScript({
      selector: "#cta",
      quotes: [],
      fix: { kind: "reword", text: "Use plainer words", testable: true, replacementText: "Book a lesson" },
    } as unknown as Finding);
    runInjected(script, fakeDocument([], () => el));
    expect(el.textContent).toBe("Book a lesson");
  });
});
