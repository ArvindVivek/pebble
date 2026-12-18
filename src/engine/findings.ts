/**
 * Problems reported by testers merge into Findings: same screen and same
 * selector, or same screen and titles sharing half their words. Each finding
 * keeps up to 3 quotes and carries annotations (box, tap, note) as fractions of
 * the capture. index is the order first found, which is the pin number.
 */
import {
  TESTABLE_FIX_KINDS,
  type Annotation,
  type Finding,
  type FixKind,
  type Rect,
} from "@/contracts/run";
import { rewordTarget } from "@/lib/fix-script";

export interface ProblemReport {
  screenId: string;
  title: string;
  severity: "stuck" | "slowed";
  testerId: string;
  /** Element the problem is about, when the report points at a marked element. */
  selector?: string;
  rect?: Rect;
  /** Where the tester tapped, as fractions, when they clicked. */
  pointer?: { x: number; y: number };
  quote: string;
  fixKind: FixKind;
  fixText: string;
  replacementText?: string;
  /** The frame the report was made on; see Finding.view. */
  view?: Finding["view"];
}

// Stopwords never count toward "titles share half their words".
const TITLE_STOPWORDS = new Set(["the", "a", "an", "is", "are", "to", "of", "on", "in", "and", "for", "this", "that", "it", "with", "cannot", "can", "not", "hard", "find", "here", "page"]);

function titleWords(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !TITLE_STOPWORDS.has(w)),
  );
}

/** True when at least half of the smaller title's words appear in both. */
export function titlesShareHalfWords(a: string, b: string): boolean {
  const wa = titleWords(a);
  const wb = titleWords(b);
  if (wa.size === 0 || wb.size === 0) return false;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared += 1;
  return shared >= Math.ceil(Math.min(wa.size, wb.size) / 2);
}

export interface ProblemKey {
  screenId: string;
  title: string;
  selector?: string;
}

export function sameProblem(a: ProblemKey, b: ProblemKey): boolean {
  if (a.screenId !== b.screenId) return false;
  if (a.selector && b.selector && a.selector === b.selector) return true;
  return titlesShareHalfWords(a.title, b.title);
}

function shortHash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

const MAX_QUOTES = 3;

function fixIsTestable(fix: Finding["fix"], quotes: Finding["quotes"], hasSelector: boolean): boolean {
  if (!(TESTABLE_FIX_KINDS as readonly string[]).includes(fix.kind)) return false;
  if (hasSelector) return true;
  return fix.kind === "reword" && rewordTarget({ fix, quotes }) !== undefined;
}

function buildAnnotations(p: ProblemReport, index: number): Annotation[] {
  const out: Annotation[] = [];
  const id = shortHash(`${p.screenId}:${p.selector ?? p.title}`);
  const box: Rect = p.rect ?? { x: 0.4, y: 0.4, w: 0.2, h: 0.08 };
  out.push({ id: `${id}-box`, kind: "box", rect: box, index });
  if (p.pointer) {
    // A tiny rect centered on the tap point; the UI draws the 14px ring there.
    out.push({
      id: `${id}-tap`,
      kind: "tap",
      rect: { x: p.pointer.x - 0.012, y: p.pointer.y - 0.02, w: 0.024, h: 0.04 },
      testerId: p.testerId,
    });
  }
  // Note sits right of the box when there is room, else left of it.
  const rightOfBox = box.x + box.w < 0.6;
  out.push({
    id: `${id}-note`,
    kind: "note",
    rect: {
      x: rightOfBox ? Math.min(box.x + box.w + 0.01, 0.85) : Math.max(box.x - 0.25, 0.01),
      y: Math.min(box.y, 0.8),
      w: 0.22,
      h: 0.12,
    },
    text: p.title,
    testerId: p.testerId,
  });
  return out;
}

export class Findings {
  readonly list: Finding[] = [];

  /** Adds or merges a problem. Returns the finding plus whether it was new. */
  upsert(p: ProblemReport): { finding: Finding; isNew: boolean } {
    const existing = this.list.find((f) => sameProblem(p, f));
    if (!existing) {
      const quotes = [{ testerId: p.testerId, text: p.quote }];
      const fix: Finding["fix"] = {
        kind: p.fixKind,
        text: p.fixText,
        // Usually a fix needs the element the tester pointed at; a reword also works
        // when its quoted phrase appears in a tester quote.
        testable: false,
        ...(p.replacementText ? { replacementText: p.replacementText } : {}),
      };
      fix.testable = fixIsTestable(fix, quotes, Boolean(p.selector));
      const finding: Finding = {
        id: `f${shortHash(`${p.screenId}:${p.selector ?? p.title}`)}`,
        index: this.list.length + 1,
        title: p.title,
        screenId: p.screenId,
        severity: p.severity,
        testerIds: [p.testerId],
        annotations: buildAnnotations(p, this.list.length + 1),
        quotes,
        selector: p.selector,
        ...(p.view ? { view: p.view } : {}),
        fix,
      };
      this.list.push(finding);
      return { finding, isNew: true };
    }
    // Merge into the existing finding.
    if (p.severity === "stuck") existing.severity = "stuck";
    if (!existing.testerIds.includes(p.testerId)) existing.testerIds.push(p.testerId);
    const hasQuote = existing.quotes.some((q) => q.testerId === p.testerId);
    if (!hasQuote && existing.quotes.length < MAX_QUOTES) {
      existing.quotes.push({ testerId: p.testerId, text: p.quote });
    }
    if (!existing.selector && p.selector) {
      existing.selector = p.selector;
    }
    // A later quote can supply the phrase a reword fix needs, and a later
    // selector can supply the element; recompute so the fix becomes testable.
    existing.fix.testable = fixIsTestable(existing.fix, existing.quotes, Boolean(existing.selector));
    return { finding: existing, isNew: false };
  }

  byId(id: string): Finding | undefined {
    return this.list.find((f) => f.id === id);
  }

  /** How many distinct testers found each finding; feeds the Chao1 estimate. */
  finderCounts(): number[] {
    return this.list.map((f) => f.testerIds.length);
  }
}
