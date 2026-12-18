/**
 * Casting: five free checks on the first page (phone layout, unexplained words,
 * page weight, tab reach, contrast), then one model call that returns a wave of
 * four testers written for this app. Later waves see the problems found so far
 * and lean roles toward unique problems.
 */
import { z } from "zod";
import type { CastingCheck, SituationId, Tester } from "@/contracts/run";
import { callModel, getUsage } from "./model";
import { goto, newPage, capture, VIEWPORTS, type PageHandle } from "./browser";
import { emit, saveCapture, type RunHandle } from "./store";
import { COMMON_WORDS } from "./common-words";
import { seedFor } from "./tester";

/** The target page could not be opened at all. */
export class OpenError extends Error {}

export const SITUATION_IDS = ["phone", "hurry", "new", "zoomed", "slow", "keyboard", "sunlight", "knows"] as const;

const CastWaveSchema = z.object({
  testers: z
    .array(
      z.object({
        role: z.string().min(2).max(60),
        goal: z.string().min(5).max(220),
        situations: z.array(z.enum(SITUATION_IDS)).min(1).max(2),
        castReason: z.string().min(5).max(160),
      }),
    )
    .length(4),
});

interface DesktopAudit {
  title: string;
  text: string;
  words: string[];
  transferBytes: number;
  loadMs: number;
  unreachable: string[];
  clickableDivs: number;
  lowContrast: number;
  lowContrastSample: string;
}

const auditInPage = (): DesktopAudit => {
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
    const hi = Math.max(luminance(a), luminance(b));
    const lo = Math.min(luminance(a), luminance(b));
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
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4;
  };
  const labelOf = (el: Element) =>
    (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 30);

  const words = new Set<string>();
  for (const w of (document.body?.innerText || "").toLowerCase().split(/[^a-z]+/)) {
    if (w.length >= 3) words.add(w);
    if (words.size >= 800) break;
  }

  let lowContrast = 0;
  let lowContrastSample = "";
  const seen = new Set<Element>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let checked = 0;
  while (walker.nextNode() && checked < 300) {
    const node = walker.currentNode as Text;
    if (!node.textContent.trim()) continue;
    const el = node.parentElement;
    if (!el || seen.has(el) || !visible(el)) continue;
    seen.add(el);
    checked += 1;
    const fg = parseRgba(window.getComputedStyle(el).color);
    if (!fg) continue;
    if (contrast(fg, backgroundOf(el)) < 4.5) {
      lowContrast += 1;
      if (!lowContrastSample) lowContrastSample = node.textContent.trim().slice(0, 30);
    }
  }

  const unreachable: string[] = [];
  const interactive = document.querySelectorAll(
    'a[href], button, input, select, textarea, summary, [role="button"], [role="link"]',
  );
  for (const el of Array.from(interactive)) {
    if (!visible(el)) continue;
    const disabled =
      el instanceof HTMLButtonElement || el instanceof HTMLInputElement ||
      el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
        ? el.disabled
        : false;
    // A disabled control is intentionally not tabbable; that is not a keyboard gap.
    if (disabled) continue;
    if (el instanceof HTMLElement && el.tabIndex === -1) {
      unreachable.push(labelOf(el));
    }
  }

  let clickableDivs = 0;
  for (const el of Array.from(document.querySelectorAll("[onclick], [role='button'], [role='link']"))) {
    const tag = el.tagName;
    if (tag === "A" || tag === "BUTTON" || tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "SUMMARY") continue;
    if (el instanceof HTMLElement && el.tabIndex >= 0) continue; // reachable, so not a gap
    if (visible(el)) clickableDivs += 1;
  }

  const nav = (performance.getEntriesByType("navigation")[0] ?? {}) as PerformanceNavigationTiming;
  let transferBytes = nav.transferSize ?? 0;
  for (const r of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
    transferBytes += r.transferSize ?? 0;
  }
  const loadMs = nav.loadEventEnd || nav.domContentLoadedEventEnd || nav.duration || 0;

  return {
    title: document.title.slice(0, 80),
    text: (document.body?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 1500),
    words: Array.from(words),
    transferBytes,
    loadMs,
    unreachable: unreachable.slice(0, 3),
    clickableDivs,
    lowContrast,
    lowContrastSample,
  };
};

interface PhoneAudit {
  viewportMeta: boolean;
  scrollWidth: number;
  hscroll: boolean;
}

const phoneAuditInPage = (): PhoneAudit => {
  const de = document.documentElement;
  const scrollWidth = de.scrollWidth;
  return {
    viewportMeta: !!document.querySelector('meta[name="viewport"]'),
    scrollWidth,
    // 4px tolerance: rounding should not cry wolf.
    hscroll: scrollWidth - de.clientWidth > 4,
  };
};

export interface CastingContext {
  checks: CastingCheck[];
  pageTitle: string;
  pageText: string;
}

const CHECK_ORDER = ["phone-layout", "unexplained-words", "page-weight", "tab-reach", "contrast"] as const;

export async function runCastingChecks(handle: RunHandle): Promise<CastingContext> {
  const desktop: PageHandle = await newPage([]);
  let phone: PageHandle | null = null;
  try {
    await goto(desktop.page, handle.appUrl);
    if (desktop.page.url() === "about:blank") {
      throw new OpenError(`could not open ${handle.appUrl}`);
    }
    const audit = await desktop.page.evaluate(auditInPage);
    const size = VIEWPORTS[desktop.device];
    const png = await capture(desktop.page);
    emit(handle, {
      t: "casting.capture",
      capture: saveCapture(handle, "casting", png, size.width, size.height, desktop.device),
    });

    phone = await newPage(["phone"]);
    await goto(phone.page, handle.appUrl);
    const phoneAudit = await phone.page.evaluate(phoneAuditInPage);

    const uncommon = audit.words.filter((w) => !COMMON_WORDS.has(w));
    const flaggedPhone = !phoneAudit.viewportMeta || phoneAudit.hscroll;
    const flaggedWeight = audit.transferBytes > 2 * 1024 * 1024 || audit.loadMs > 3000;
    const flaggedTab = audit.unreachable.length > 0 || audit.clickableDivs > 0;
    const flaggedContrast = audit.lowContrast > 0;

    const byId: Record<string, CastingCheck> = {
      "phone-layout": {
        id: "phone-layout",
        label: flaggedPhone ? "No phone layout" : "Phone layout ok",
        flagged: flaggedPhone,
        evidence: !phoneAudit.viewportMeta
          ? `No viewport meta tag; page is ${phoneAudit.scrollWidth} px wide at 390 px`
          : phoneAudit.hscroll
            ? `Page scrolls sideways by ${phoneAudit.scrollWidth - 390} px at 390 px`
            : "Fits a 390 px phone screen",
      },
      "unexplained-words": {
        id: "unexplained-words",
        label: uncommon.length >= 3 ? "Unexplained words" : "Plain words",
        flagged: uncommon.length >= 3,
        evidence:
          uncommon.length >= 3
            ? `${uncommon.length} unexplained words: ${uncommon.slice(0, 5).join(", ")}`
            : "Page words are mostly plain English",
      },
      "page-weight": {
        id: "page-weight",
        label: flaggedWeight ? "Heavy page" : "Loads fast",
        flagged: flaggedWeight,
        evidence: `${(audit.transferBytes / (1024 * 1024)).toFixed(1)} MB transferred, load took ${(audit.loadMs / 1000).toFixed(1)} s`,
      },
      "tab-reach": {
        id: "tab-reach",
        label: flaggedTab ? "Keyboard gaps" : "Keyboard ok",
        flagged: flaggedTab,
        evidence:
          audit.unreachable.length > 0 || audit.clickableDivs > 0
            ? `Tab cannot reach ${audit.unreachable.length} controls${audit.unreachable[0] ? ` (first: "${audit.unreachable[0]}")` : ""}; ${audit.clickableDivs} clickable divs`
            : "Every control is reachable with Tab",
      },
      contrast: {
        id: "contrast",
        label: flaggedContrast ? "Low contrast" : "Contrast ok",
        flagged: flaggedContrast,
        evidence: flaggedContrast
          ? `${audit.lowContrast} texts under 4.5:1 contrast (first: "${audit.lowContrastSample}")`
          : "All sampled text meets 4.5:1",
      },
    };

    const checks = CHECK_ORDER.map((id) => byId[id]);
    for (const check of checks) emit(handle, { t: "casting.check", check });
    return { checks, pageTitle: audit.title, pageText: audit.text };
  } finally {
    await desktop.context.close().catch(() => {});
    if (phone) await phone.context.close().catch(() => {});
  }
}

/** One model call that casts a wave of four testers for this app. */
export async function castWave(
  handle: RunHandle,
  wave: number,
  casting: CastingContext,
): Promise<Tester[]> {
  const problems = handle.findings.list.map((f) => ({
    title: f.title,
    testers: f.testerIds.length,
  }));
  const userText = [
    `Wave ${wave}.`,
    `App URL: ${handle.appUrl}`,
    `Purpose from the user: ${handle.purpose ?? "not given"}`,
    `Page title: ${casting.pageTitle || "untitled"}`,
    `Page text (start): ${casting.pageText || "(empty)"}`,
    ...casting.checks.map((c) => `check: ${c.id} ${c.flagged ? "flagged" : "ok"}`),
    ...(problems.length > 0
      ? [
          "Problems found so far:",
          ...problems.map((p) => `problem: ${p.title} (${p.testers} testers)`),
        ]
      : []),
  ].join("\n");

  const system = [
    "You cast simulated testers for a website, wave by wave.",
    "Reply with one JSON object matching the schema: exactly four testers for this wave.",
    "- role: one line, a kind of real person this app serves.",
    "- goal: at most 2 lines, written for THIS app from the page text, something they would really try to do.",
    "- situations: 1 or 2 of: phone, hurry, new, zoomed, slow, keyboard, sunlight, knows.",
    "- castReason: one plain line that cites a check or something on the page.",
    "Prefer situations the flagged checks support. At least one tester must have no limits besides knows or new.",
    "Make the four roles different. In later waves, read the problems found so far and lean roles toward the ones only one tester hit.",
  ].join("\n");

  const result = await callModel({
    system,
    parts: [userText],
    schema: CastWaveSchema,
    schemaName: "casting-wave",
    affinity: `cast-${handle.id}`,
  });
  emit(handle, { t: "usage", usage: getUsage() });

  const testers: Tester[] = result.value.testers.map((t, i) => ({
    id: `w${wave}-${i + 1}`,
    seed: seedFor(t.role),
    role: t.role,
    goal: t.goal,
    situations: t.situations as [SituationId] | [SituationId, SituationId],
    wave,
    castReason: t.castReason,
  }));
  // The model is told, but the run guarantees it: someone with no limits.
  const unhindered = (s: readonly SituationId[]) => s.every((x) => x === "knows" || x === "new");
  if (!testers.some((t) => unhindered(t.situations))) {
    testers[testers.length - 1].situations = ["knows"];
    testers[testers.length - 1].castReason = "A tester with no limits, for a fair baseline";
  }
  return testers;
}
