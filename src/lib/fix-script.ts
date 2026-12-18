/**
 * The fix as a self-contained script: the engine injects it before every page
 * load during a retest, and the demo injects the same script into a live copy
 * of the page so a visitor can click through the fixed version themselves.
 */
import type { Finding } from "@/contracts/run";

const ACCENT = "#8C9BFF";
const INK = "#0B0D12";

/**
 * The stand-out change as CSS properties, shared by the After capture and the retest.
 * A solid fill with dark text (about 8:1 contrast): a see-through tint left a
 * gray-on-gray button just as faded as before, so retests saw no difference.
 */
export const STAND_OUT_STYLE: Record<string, string> = {
  opacity: "1",
  filter: "none",
  "font-size": "1.15em",
  "font-weight": "700",
  color: INK,
  background: ACCENT,
  "border-color": ACCENT,
  "box-shadow": "0 0 0 4px rgba(140,155,255,0.35)",
};

/** Adds a style tag to the page; waits for DOMContentLoaded because init scripts run before the document has any elements. */
function styleScript(css: string): string {
  return `(function(){var add=function(){var s=document.createElement("style");s.setAttribute("data-pebble-fix","");s.textContent=${JSON.stringify(
    css,
  )};(document.head||document.documentElement).appendChild(s);};if(document.head)add();else document.addEventListener("DOMContentLoaded",add,{once:true});})();`;
}

/** The style/JS injected before every page load during a retest visit. */
export function fixInitScript(finding: Finding): string {
  const selector = finding.selector ?? "";
  switch (finding.fix.kind) {
    case "remove":
      return styleScript(`${selector} { display: none !important; }`);
    case "stand-out":
      return styleScript(
        `${selector} { ${Object.entries(STAND_OUT_STYLE)
          .map(([k, v]) => `${k}: ${v} !important;`)
          .join(" ")} }`,
      );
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
