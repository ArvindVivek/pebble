/**
 * Try this fix: apply the change to a copy of the finding's screen with a tiny
 * safe language (remove, reword, stand-out), screenshot it, then send the same
 * testers back for a second visit with the change injected on every page load.
 * Untestable kinds get an immediate "untested" verdict.
 */
import type { Finding, FixKind, Outcome } from "@/contracts/run";
import { emit, saveCapture, type RunHandle } from "./store";
import { goto, newPage, capture, VIEWPORTS } from "./browser";
import { runVisit } from "./tester";

const ACCENT = "#8C9BFF";

/** The style/JS injected before every page load during a retest visit. */
export function fixInitScript(finding: Finding): string {
  const selector = finding.selector ?? "";
  switch (finding.fix.kind) {
    case "remove":
      return `(function(){var s=document.createElement("style");s.textContent=${JSON.stringify(
        `${selector} { display: none !important; }`,
      )};(document.head||document.documentElement).appendChild(s);})();`;
    case "stand-out":
      return `(function(){var s=document.createElement("style");s.textContent=${JSON.stringify(
        `${selector} { font-size: 2em !important; font-weight: 700 !important; outline: 3px solid ${ACCENT} !important; background-color: rgba(140,155,255,0.22) !important; }`,
      )};(document.head||document.documentElement).appendChild(s);})();`;
    case "reword": {
      const replacement = finding.fix.replacementText ?? finding.fix.text;
      return `(function(){
        var sel = ${JSON.stringify(selector)}, rep = ${JSON.stringify(replacement)};
        var done = false;
        var apply = function(){
          var el = document.querySelector(sel);
          if (el && el.textContent !== rep) { el.textContent = rep; }
        };
        var run = function(){
          apply();
          if (done) return; done = true;
          new MutationObserver(apply).observe(document.documentElement, { childList: true, subtree: true });
        };
        if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", run, { once: true }); }
        else { run(); }
      })();`;
    }
    default:
      return "";
  }
}

interface AppliedChange {
  rect: { x: number; y: number; w: number; h: number };
}

function applyOnceArgs(finding: Finding): { selector: string; kind: FixKind; replacement: string } {
  return {
    selector: finding.selector ?? "",
    kind: finding.fix.kind,
    replacement: finding.fix.replacementText ?? finding.fix.text,
  };
}

const applyOnceInPage = (args: { selector: string; kind: FixKind; replacement: string }): AppliedChange => {
  const found = document.querySelector(args.selector);
  if (!found) throw new Error("element not found on the screen");
  const el = found as HTMLElement;
  const r = el.getBoundingClientRect();
  const rect = {
    x: r.left / window.innerWidth,
    y: r.top / window.innerHeight,
    w: r.width / window.innerWidth,
    h: r.height / window.innerHeight,
  };
  if (args.kind === "remove") {
    el.style.setProperty("display", "none", "important");
  } else if (args.kind === "reword") {
    el.textContent = args.replacement;
  } else {
    el.style.setProperty("font-size", "2em", "important");
    el.style.setProperty("font-weight", "700", "important");
    el.style.setProperty("outline", "3px solid #8C9BFF", "important");
    el.style.setProperty("background-color", "rgba(140,155,255,0.22)", "important");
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
    for (const testerId of finding.testerIds) {
      const tester = handle.testers.get(testerId);
      if (!tester) continue;
      // Sequential: the verdict pebbles are meant to flip one by one.
      const result = await runVisit({ handle, tester, initScript, quiet: true });
      const afterOutcome: Outcome = result.outcome === "left" ? before[testerId] : result.outcome;
      afterOutcomes[testerId] = afterOutcome;
      emit(handle, {
        t: "retest.result",
        findingId,
        testerId,
        before: before[testerId],
        after: afterOutcome,
      });
    }

    const ids = Object.keys(afterOutcomes);
    const throughBefore = ids.filter((id) => before[id] === "through").length;
    const throughAfter = ids.filter((id) => afterOutcomes[id] === "through").length;
    const verdict =
      throughAfter > throughBefore ? "helped" : throughAfter < throughBefore ? "worse" : "no-difference";
    emit(handle, {
      t: "fix.verdict",
      findingId,
      verdict,
      through: throughAfter,
      total: finding.testerIds.length,
    });
  } catch (err) {
    console.error(`[pebble] fix ${findingId} on run ${handle.id} failed:`, err);
    emit(handle, { t: "fix.failed", findingId });
  } finally {
    handle.fixRunning = false;
  }
}
