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

/** The exact words a reword should replace: the first phrase quoted in the fix text ('…' or "…" or “…”)
 *  that appears, case-insensitively, inside one of the tester quotes. Undefined when none does. */
export function rewordTarget(finding: Pick<Finding, "fix" | "quotes">): string | undefined {
  const quoted = /'([^']+)'|"([^"]+)"|“([^”]+)”/g;
  for (let m = quoted.exec(finding.fix.text); m; m = quoted.exec(finding.fix.text)) {
    const phrase = m[1] ?? m[2] ?? m[3];
    const needle = phrase.toLowerCase();
    for (const q of finding.quotes) {
      const at = q.text.toLowerCase().indexOf(needle);
      if (at !== -1) return q.text.slice(at, at + phrase.length);
    }
  }
  return undefined;
}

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
      const target = rewordTarget(finding) ?? null;
      return `(function(){
        var sel = ${JSON.stringify(selector)}, rep = ${JSON.stringify(replacement)}, target = ${JSON.stringify(target)};
        var done = false;
        var apply = function(){
          if (target) {
            if (!document.body) return;
            var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            var node;
            while ((node = walker.nextNode())) {
              var v = node.nodeValue;
              if (!v || v.indexOf(target) === -1) continue;
              node.nodeValue = v.split(target).join(rep);
            }
            return;
          }
          if (!sel) return;
          var el;
          try { el = document.querySelector(sel); } catch (e) { return; }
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
    case "add": {
      const text = finding.fix.replacementText ?? "";
      if (!selector || !text) return "";
      return `(function(){
        var sel = ${JSON.stringify(selector)}, text = ${JSON.stringify(text)}, css = ${JSON.stringify(ADDED_NOTE_CSS)};
        var apply = function(){
          var els;
          try { els = document.querySelectorAll(sel); } catch (e) { return; }
          els.forEach(function(el){
            var next = el.nextElementSibling;
            if (next && next.hasAttribute("data-pebble-fix")) return;
            var p = document.createElement("p");
            p.setAttribute("data-pebble-fix", "");
            p.setAttribute("style", css);
            p.textContent = text;
            el.insertAdjacentElement("afterend", p);
          });
        };
        var run = function(){ apply(); new MutationObserver(apply).observe(document.documentElement, { childList: true, subtree: true }); };
        if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", run, { once: true }); }
        else { run(); }
      })();`;
    }
    case "change": {
      const text = finding.fix.replacementText ?? "";
      if (!selector || !text) return "";
      return `(function(){
        var sel = ${JSON.stringify(selector)}, text = ${JSON.stringify(text)}, key = "pebble-keep:" + sel;
        var apply = function(){
          var el;
          try { el = document.querySelector(sel); } catch (e) { return; }
          if (!el) return;
          var tag = el.tagName;
          if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
            // A form field keeps what the person typed when they leave the page and come back.
            if (el.getAttribute("data-pebble-fix") === null) {
              el.setAttribute("data-pebble-fix", "");
              var saved = sessionStorage.getItem(key);
              if (saved !== null && !el.value) el.value = saved;
              el.addEventListener("input", function(){ sessionStorage.setItem(key, el.value); });
            }
            return;
          }
          if (el.textContent !== text) el.textContent = text;
        };
        var run = function(){ apply(); new MutationObserver(apply).observe(document.documentElement, { childList: true, subtree: true }); };
        if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", run, { once: true }); }
        else { run(); }
      })();`;
    }
    default:
      return "";
  }
}

/** How an added line looks on the page: a soft callout so the change is easy to spot. */
export const ADDED_NOTE_CSS =
  "margin:8px 0 0;padding:8px 12px;border-radius:8px;background:#eef1ff;color:#1d2340;font-size:14px;font-weight:600;line-height:1.4;border-left:3px solid #8C9BFF;";

/** Whether a fix can be applied to a copy of the page, given its kind and what the tester reported. */
export function fixIsTestable(
  fix: Pick<Finding["fix"], "kind" | "text" | "replacementText">,
  quotes: Finding["quotes"],
  hasSelector: boolean,
): boolean {
  switch (fix.kind) {
    case "remove":
    case "stand-out":
      return hasSelector;
    case "reword":
      return hasSelector || rewordTarget({ fix: fix as Finding["fix"], quotes }) !== undefined;
    case "add":
    case "change":
      return hasSelector && Boolean(fix.replacementText);
    default:
      return false;
  }
}
