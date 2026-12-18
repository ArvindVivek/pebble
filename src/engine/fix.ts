/**
 * Try this fix: apply the change to a copy of the finding's screen with a tiny
 * safe language (remove, reword, stand-out, add a line, change text or keep
 * what was typed in a field), screenshot it, then send the same
 * testers back for a second visit with the change injected on every page load.
 * Untestable kinds get an immediate "untested" verdict.
 */
import type { Finding, FixKind, Outcome, Verdict } from "@/contracts/run";
import { emit, saveCapture, type RunHandle } from "./store";
import { goto, newPage, capture, VIEWPORTS } from "./browser";
import { runVisit } from "./tester";
import { sameProblem } from "./findings";
import { ADDED_NOTE_CSS, STAND_OUT_STYLE, fixInitScript, rewordTarget } from "@/lib/fix-script";

export { fixInitScript };

const RANK: Record<Outcome, number> = { stuck: 0, slowed: 1, through: 2 };

export function decideVerdict(
  rows: { before: Outcome; after: Outcome; cleared: boolean }[],
): Verdict {
  if (rows.some((r) => RANK[r.after] < RANK[r.before])) return "worse";
  const cleared = rows.filter((r) => r.cleared).length;
  if (cleared * 2 >= rows.length && cleared > 0) return "helped";
  return "no-difference";
}

interface AppliedChange {
  rect: { x: number; y: number; w: number; h: number };
}

interface ApplyOnceArgs {
  selector: string;
  kind: FixKind;
  replacement: string;
  target: string | null;
  standOut: Record<string, string>;
  noteCss: string;
}

function applyOnceArgs(finding: Finding): ApplyOnceArgs {
  return {
    selector: finding.selector ?? "",
    kind: finding.fix.kind,
    replacement: finding.fix.replacementText ?? finding.fix.text,
    target: rewordTarget(finding) ?? null,
    standOut: STAND_OUT_STYLE,
    noteCss: ADDED_NOTE_CSS,
  };
}

export const applyOnceInPage = (args: ApplyOnceArgs): AppliedChange => {
  if (args.kind === "reword" && args.target) {
    const target = args.target;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let first: Node | null = null;
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const v = node.nodeValue;
      if (!v || v.indexOf(target) === -1) continue;
      if (!first) first = node;
      node.nodeValue = v.split(target).join(args.replacement);
    }
    const parent = first?.parentElement;
    if (!first || !parent) throw new Error("text not found on the screen");
    const r = parent.getBoundingClientRect();
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    return { rect: { x: r.left / vw, y: r.top / vh, w: r.width / vw, h: r.height / vh } };
  }
  const found = document.querySelector(args.selector);
  if (!found) throw new Error("element not found on the screen");
  const el = found as HTMLElement;
  // Fractions of what the screenshot shows (the visual viewport). A phone page with something
  // too wide grows innerWidth/innerHeight past the screen, which would put every box too high.
  const vw = window.visualViewport?.width ?? window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const toRect = (r: DOMRect) => ({ x: r.left / vw, y: r.top / vh, w: r.width / vw, h: r.height / vh });
  if (args.kind === "add") {
    // Every match gets the line (each lesson card, say); the box marks the first one.
    let first: HTMLElement | null = null;
    document.querySelectorAll(args.selector).forEach((match) => {
      const p = document.createElement("p");
      p.setAttribute("data-pebble-fix", "");
      p.setAttribute("style", args.noteCss);
      p.textContent = args.replacement;
      match.insertAdjacentElement("afterend", p);
      first ??= p;
    });
    return { rect: toRect((first ?? el).getBoundingClientRect()) };
  }
  if (args.kind === "change") {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      // The After shot shows the field still holding what the tester typed.
      el.value = args.replacement;
    } else {
      el.textContent = args.replacement;
    }
    return { rect: toRect(el.getBoundingClientRect()) };
  }
  const rect = toRect(el.getBoundingClientRect());
  if (args.kind === "remove") {
    el.style.setProperty("display", "none", "important");
  } else if (args.kind === "reword") {
    el.textContent = args.replacement;
  } else {
    for (const [prop, value] of Object.entries(args.standOut)) el.style.setProperty(prop, value, "important");
  }
  return { rect };
};

export async function applyFix(handle: RunHandle, findingId: string): Promise<void> {
  const finding = handle.findings.byId(findingId);
  if (!finding) return;
  handle.fixRunning = true;
  try {
    emit(handle, { t: "fix.applying", findingId });

    if (!finding.fix.testable) {
      emit(handle, { t: "fix.verdict", findingId, verdict: "untested", through: 0, total: 0 });
      return;
    }

    const screen = handle.screens.get(finding.screenId);
    if (!screen || !screen.url) throw new Error(`no stored URL for screen ${finding.screenId}`);

    // Open the finding's screen and apply the change once, for the After capture.
    // Same situations and scroll as the frame the problem was reported on.
    const preview = await newPage(finding.view?.situations ?? []);
    try {
      await goto(preview.page, screen.url);
      const scrollY = finding.view?.scrollY ?? 0;
      if (scrollY > 0) await preview.page.evaluate((y) => window.scrollTo(0, y), scrollY);
      const applied = await preview.page.evaluate(applyOnceInPage, applyOnceArgs(finding));
      const size = VIEWPORTS[preview.device];
      const png = await capture(preview.page);
      const after = saveCapture(handle, `fix-${finding.id}`, png, size.width, size.height, preview.device);
      emit(handle, { t: "fix.applied", findingId, after, changed: applied.rect });
    } finally {
      await preview.context.close().catch(() => {});
    }

    // Same testers, second visit, with the change injected on every page load.
    const initScript = fixInitScript(finding);
    const before: Record<string, Outcome> = {};
    for (const testerId of finding.testerIds) {
      before[testerId] = handle.testerOutcomes.get(testerId) ?? "stuck";
    }
    const afterOutcomes: Record<string, Outcome> = {};
    const rows: { before: Outcome; after: Outcome; cleared: boolean }[] = [];
    for (const testerId of finding.testerIds) {
      const tester = handle.testers.get(testerId);
      if (!tester) continue;
      // Sequential: the verdict pebbles are meant to flip one by one.
      const result = await runVisit({ handle, tester, initScript, quiet: true });
      const afterOutcome: Outcome = result.outcome === "left" ? before[testerId] : result.outcome;
      const cleared =
        result.outcome !== "left" && !result.problems.some((p) => sameProblem(p, finding));
      afterOutcomes[testerId] = afterOutcome;
      rows.push({ before: before[testerId], after: afterOutcome, cleared });
      const seen = result.problems.slice(0, 3).map((p) => p.title.slice(0, 120));
      console.log(
        `[pebble] retest ${findingId} ${testerId} cleared=${cleared} seen=${JSON.stringify(seen)} steps=${result.steps} end=${result.end}`,
      );
      emit(handle, {
        t: "retest.result",
        findingId,
        testerId,
        before: before[testerId],
        after: afterOutcome,
        cleared,
        seen,
      });
    }

    const ids = Object.keys(afterOutcomes);
    const throughAfter = ids.filter((id) => afterOutcomes[id] === "through").length;
    const verdict = decideVerdict(rows);
    emit(handle, {
      t: "fix.verdict",
      findingId,
      verdict,
      through: throughAfter,
      total: finding.testerIds.length,
      cleared: rows.filter((r) => r.cleared).length,
    });
  } catch (err) {
    console.error(`[pebble] fix ${findingId} on run ${handle.id} failed:`, err);
    emit(handle, { t: "fix.failed", findingId });
  } finally {
    handle.fixRunning = false;
  }
}
