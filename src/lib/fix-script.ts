/**
 * The fix as a self-contained script: the engine injects it before every page
 * load during a retest, and the demo injects the same script into a live copy
 * of the page so a visitor can click through the fixed version themselves.
 */
import type { Finding } from "@/contracts/run";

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
