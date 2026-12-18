/**
 * Set-of-marks: number the visible interactive elements of a page, draw small
 * numbered labels for the screenshot, then remove them. The model points at
 * numbers; the returned selector maps a number back to the element.
 *
 * Situations shape the list: keyboard keeps only tab-reachable elements in tab
 * order; sunlight drops elements whose text contrast is under 3:1 (washed out
 * by the sun); new covers unknown words in the labels.
 */
import type { Page } from "playwright";
import type { Rect, SituationId } from "@/contracts/run";
import { coverWords } from "./common-words";

export interface Mark {
  n: number;
  label: string;
  role: string;
  /** Fractions of the viewport, for annotations and the pointer. */
  rect: Rect;
  /** Stable CSS selector that maps this number back to the element. */
  selector: string;
}

export interface MarksResult {
  marks: Mark[];
  /** What the model reads: the screen with numbered tags on each element. */
  png: Buffer;
  /** What people see in the app: the same screen without the tags. */
  clean: Buffer;
}

// 30 marks keeps the overlay readable and the prompt small; a page that needs
// more numbered elements is already its own problem.
const MAX_MARKS = 30;

interface RawMark {
  label: string;
  role: string;
  x: number;
  y: number;
  w: number;
  h: number;
  selector: string;
}

interface CollectArgs {
  keyboard: boolean;
  sunlight: boolean;
  limit: number;
}

const collectInPage = (args: CollectArgs): { marks: RawMark[]; vw: number; vh: number } => {
  const CANDIDATES =
    'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [tabindex]:not([tabindex="-1"])';

  const parseRgba = (s: string): number[] | null => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(",").map((p) => parseFloat(p));
    if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
    if (parts.length === 3) parts.push(1);
    return parts;
  };
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const luminance = (rgb: number[]) =>
    0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
  const contrast = (a: number[], b: number[]) => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  };
  const backgroundOf = (el: Element): number[] => {
    let node: Element | null = el;
    while (node) {
      const bg = parseRgba(window.getComputedStyle(node).backgroundColor);
      if (bg && bg[3] > 0) return bg;
      node = node.parentElement;
    }
    return [255, 255, 255, 1];
  };
  const readable = (el: Element): boolean => {
    const text = (el.textContent || "").trim();
    if (!text) return true; // icon-only controls cannot be judged; keep them
    const fg = parseRgba(window.getComputedStyle(el).color);
    if (!fg) return true;
    return contrast(fg, backgroundOf(el)) >= 3;
  };

  const rectOf = (el: Element) => el.getBoundingClientRect();
  // The screenshot is the visual viewport. On a phone page with something too wide, innerWidth and
  // innerHeight grow past the screen, and dividing by them would put every box too high and left.
  const viewW = window.visualViewport?.width ?? window.innerWidth;
  const viewH = window.visualViewport?.height ?? window.innerHeight;
  const onScreen = (r: DOMRect) =>
    r.width >= 5 && r.height >= 5 && r.bottom > 0 && r.right > 0 && r.top < viewH && r.left < viewW;

  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const labelOf = (el: Element): string => {
    let t = el.getAttribute("aria-label") || el.getAttribute("title") || "";
    if (!t) {
      const tag = el.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        const input = el as HTMLInputElement;
        t = input.placeholder || input.value || el.getAttribute("name") || "";
      } else {
        t = clean(el.textContent || "");
      }
    }
    t = clean(t);
    return t.length > 60 ? t.slice(0, 57) + "..." : t;
  };
  const roleOf = (el: Element): string => {
    const tag = el.tagName.toLowerCase();
    const map: Record<string, string> = { a: "link", button: "button", input: "input", select: "select", textarea: "textarea", summary: "summary" };
    const role = el.getAttribute("role");
    if (role) return role;
    if (map[tag]) return map[tag];
    // A styled div or span with a pointer cursor is a button to a mouse user.
    return getComputedStyle(el).cursor === "pointer" ? "button" : "element";
  };
  const cssPath = (el: Element): string => {
    if (el.id) {
      const byId = "#" + window.CSS.escape(el.id);
      if (document.querySelectorAll(byId).length === 1) return byId;
    }
    const positional = (): string => {
      const parts: string[] = [];
      let node: Element | null = el;
      while (node && node !== document.body) {
        const parent: Element | null = node.parentElement;
        if (!parent) break;
        const idx = Array.from(parent.children).indexOf(node) + 1;
        parts.unshift(node.tagName.toLowerCase() + ":nth-child(" + idx + ")");
        node = parent;
      }
      return "body > " + parts.join(" > ");
    };
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node !== document.body && node !== document.documentElement) {
      if (node.id) {
        parts.unshift("#" + window.CSS.escape(node.id));
        break;
      }
      const current: Element = node;
      let part = current.tagName.toLowerCase();
      const parent: Element | null = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children);
        const sameTag = siblings.filter((c) => c.tagName === current.tagName);
        if (sameTag.length > 1) part += ":nth-of-type(" + (sameTag.indexOf(current) + 1) + ")";
      }
      parts.unshift(part);
      node = current.parentElement;
    }
    const path = parts.join(" > ");
    return document.querySelectorAll(path).length === 1 ? path : positional();
  };

  const isDisabled = (el: Element) =>
    (el instanceof HTMLButtonElement || el instanceof HTMLInputElement ||
      el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) && el.disabled;

  let candidates: Element[] = Array.from(document.querySelectorAll(CANDIDATES));
  // Vibe-coded sites often make buttons from a div or span with a click
  // handler and a pointer cursor. A mouse user clicks those like any button
  // (Tab cannot reach them; keyboard mode drops them below). Take the outermost
  // pointer element of each such group, outside any real control.
  const pointerOnly = Array.from(document.body.querySelectorAll("div, span, li, img, svg, label, p, td"))
    .slice(0, 3000)
    .filter(
      (el) =>
        !el.matches(CANDIDATES) &&
        !el.closest(CANDIDATES) &&
        getComputedStyle(el).cursor === "pointer" &&
        !(el.parentElement && getComputedStyle(el.parentElement).cursor === "pointer"),
    );
  candidates = [...candidates, ...pointerOnly];
  candidates = candidates.filter((el) => {
    if (el.closest("[data-pebble]")) return false;
    if (!onScreen(rectOf(el))) return false;
    if (isDisabled(el)) return false;
    if (args.sunlight && !readable(el)) return false;
    return true;
  });

  const tabIndex = (el: Element) => (el instanceof HTMLElement ? el.tabIndex : -1);
  const tabReachable = (el: Element) =>
    (el instanceof HTMLAnchorElement && el.hasAttribute("href")) ||
    el instanceof HTMLButtonElement ||
    el instanceof HTMLInputElement ||
    el instanceof HTMLSelectElement ||
    el instanceof HTMLTextAreaElement ||
    el.tagName === "SUMMARY" ||
    tabIndex(el) > 0;

  if (args.keyboard) {
    // Only what Tab can reach, in tab order: positive tabindex first (by value,
    // then DOM order), then the rest in DOM order.
    candidates = candidates.filter(tabReachable);
    const positive = candidates.filter((el) => tabIndex(el) > 0);
    positive.sort((a, b) => tabIndex(a) - tabIndex(b));
    const rest = candidates.filter((el) => tabIndex(el) <= 0);
    candidates = [...positive, ...rest];
  } else {
    // Reading order: rows top to bottom, left to right within a row.
    // 32px row buckets absorb the few pixels of baseline jitter inside one line.
    candidates.sort((a, b) => {
      const ra = rectOf(a);
      const rb = rectOf(b);
      const rowA = Math.floor(ra.top / 32);
      const rowB = Math.floor(rb.top / 32);
      return rowA - rowB || ra.left - rb.left;
    });
  }

  const marks: RawMark[] = [];
  for (const el of candidates.slice(0, args.limit)) {
    const r = rectOf(el);
    marks.push({
      label: labelOf(el),
      role: roleOf(el),
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
      selector: cssPath(el),
    });
  }
  return { marks, vw: viewW, vh: viewH };
};

const overlayInPage = (marks: { n: number; x: number; y: number }[]) => {
  document.getElementById("pebble-marks")?.remove();
  const container = document.createElement("div");
  container.id = "pebble-marks";
  container.setAttribute("data-pebble", "");
  container.style.cssText =
    "position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483647;";
  for (const m of marks) {
    const label = document.createElement("div");
    label.textContent = String(m.n);
    label.style.cssText =
      `position:fixed;left:${Math.max(0, m.x - 2)}px;top:${Math.max(0, m.y - 2)}px;` +
      "font:600 10px/1.4 system-ui,sans-serif;color:#fff;background:#000c;" +
      "border:1px solid #ffffffbb;border-radius:3px;padding:0 3px;min-width:12px;text-align:center;";
    container.appendChild(label);
  }
  document.documentElement.appendChild(container);
};

const removeOverlayInPage = () => {
  document.getElementById("pebble-marks")?.remove();
};

export async function collectMarks(
  page: Page,
  situations: readonly SituationId[],
): Promise<MarksResult> {
  const { marks: raw, vw, vh } = await page.evaluate(collectInPage, {
    keyboard: situations.includes("keyboard"),
    sunlight: situations.includes("sunlight"),
    limit: MAX_MARKS,
  });
  const marks: Mark[] = raw.map((r, i) => ({
    n: i + 1,
    label: r.label,
    role: r.role,
    rect: { x: r.x / vw, y: r.y / vh, w: r.w / vw, h: r.h / vh },
    selector: r.selector,
  }));
  const clean = (await page.screenshot({ type: "png", timeout: 12_000 })) as Buffer;
  if (marks.length === 0) return { marks, png: clean, clean };
  await page.evaluate(overlayInPage, marks.map((m) => ({ n: m.n, x: m.rect.x * vw, y: m.rect.y * vh })));
  try {
    const png = (await page.screenshot({ type: "png", timeout: 12_000 })) as Buffer;
    return { marks, png, clean };
  } finally {
    // Always take the numbered labels off the page, even if the shot timed out.
    await page.evaluate(removeOverlayInPage).catch(() => {});
  }
}

/** The numbered element list the model reads. "new" testers see covered words. */
export function elementListText(marks: Mark[], cover: boolean): string {
  if (marks.length === 0) return "There are no marked elements on this screen.";
  return marks
    .map((m) => `${m.n}. ${m.role} "${cover ? coverWords(m.label) : m.label}"`)
    .join("\n");
}
