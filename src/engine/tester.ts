/**
 * One tester's visit: up to 12 steps against the live site. Each step sends the
 * fixed rules plus the tester's card (byte-identical every step, so it caches),
 * at most 3 one-line summaries of earlier steps, the marked screenshot and the
 * numbered element list. Old screenshots are never resent. Code performs the
 * action, waits for the page to settle, and decides what actually happened.
 */
import crypto from "node:crypto";
import { z } from "zod";
import type { Page } from "playwright";
import type { Capture, Outcome, SituationId, Tester } from "@/contracts/run";
import { callModel, getUsage, ModelReplyError } from "./model";
import { collectMarks, elementListText, type Mark } from "./marks";
import { newPage, goto, VIEWPORTS, type PageHandle } from "./browser";
import {
  emit,
  saveCapture,
  noteScreen,
  screenIdOf,
  type RunHandle,
} from "./store";
import type { ProblemReport } from "./findings";

// 12 steps is enough for a real task but short enough that one confused tester
// cannot stall a wave.
export const MAX_STEPS = 12;
// The last 3 steps are plenty of context; older ones only dilute the prompt.
const MAX_SUMMARIES = 3;
const SETTLE_CAP_MS = 3000;
const QUIET_MS = 500;
// Two surprises already mean confusion; the third ends the visit as stuck.
const MAX_SURPRISES = 3;
const MAX_REPEATS = 3;

export const StepAnswerSchema = z.object({
  saw: z.array(z.string().max(80)).max(6),
  expect: z.enum(["stays here", "new page", "new content", "asks for input", "error"]),
  action: z.object({
    kind: z.enum(["click", "type", "scroll", "back", "done", "leave"]),
    target: z.number().int().min(1).max(60).optional(),
    text: z.string().max(200).optional(),
  }),
  thought: z.string().min(2).max(160),
  problem: z
    .object({
      title: z.string().min(3).max(60),
      severity: z.enum(["stuck", "slowed"]),
      target: z.number().int().min(1).max(60).optional(),
      quote: z.string().min(2).max(120),
      fixKind: z.enum(["remove", "reword", "stand-out", "change", "add", "ask"]),
      fixText: z.string().min(3).max(200),
      replacementText: z.string().max(120).optional(),
    })
    .optional(),
});
export type StepAnswer = z.infer<typeof StepAnswerSchema>;

export type Expect = StepAnswer["expect"];

export type VisitEnd = "done" | "leave" | "surprises" | "repeats" | "steps" | "stop";

/**
 * The outcome rules: done is through unless it took 2+ surprises or more than
 * 8 steps (then slowed); leave, three surprises, three repeats or running out
 * of steps is stuck; a visit cut short by Stop is slowed (they neither got
 * through nor gave up).
 */
export function decideOutcome(end: VisitEnd, surprises: number, steps: number): Outcome {
  if (end === "done") return steps > 8 || surprises >= 2 ? "slowed" : "through";
  if (end === "stop") return "slowed";
  return "stuck";
}

const SITUATION_NOTES: Record<SituationId, string> = {
  phone: "on a phone: the screen is small, you use one thumb and read only what is near",
  hurry: "in a hurry: you skim, you take the fastest-looking path, you give up fast on anything slow",
  new: "new to this subject: words you do not know mean nothing to you (they appear as [covered word]); you need things spelled out",
  zoomed: "zoomed in at 200 percent: you only see a small part of the page at a time",
  slow: "on a slow connection: pages take a long time; you act before everything finishes loading",
  keyboard: "keyboard only: you move with Tab in tab order and never touch the mouse",
  sunlight: "in bright sunlight: the screen is washed out; faint text and pale controls are invisible to you",
  knows: "a long-time user of this kind of app: you know the usual patterns and skip the hand-holding",
};

/** Fixed rules plus the tester's card. Byte-identical on every step, so the provider can cache it. */
export function systemPrompt(tester: Tester): string {
  const notes = tester.situations.map((s) => SITUATION_NOTES[s]).join("; ");
  return [
    "You are one real person using a website in a real browser, one step at a time.",
    "RULES (they never change):",
    '- The screenshot shows what you see right now. Numbered tags mark elements you can act on; the element list repeats those numbers with a short label.',
    "- Answer with one JSON object that matches the schema.",
    "- thought: one short first-person line, plain words, under 20 words.",
    "- expect: what you think will happen right after your action. The system checks what really happened and counts surprises.",
    "- Report a problem once when you are stuck or badly slowed; then keep trying other ways.",
    "- For a fix of kind add or change, put the exact words to add or the new text in replacementText.",
    '- Actions: click (a target number), type (a target number plus text), scroll, back, done (you reached your goal), leave (you give up).',
    "YOUR CARD (you are this same person on every step):",
    `Role: ${tester.role}`,
    `Goal: ${tester.goal}`,
    `Situations: ${tester.situations.join(", ")}`,
    `How your situations shape you: ${notes}.`,
  ].join("\n");
}

interface PageSnapshot {
  loc: string;
  text: string;
  inputs: number;
  dialogs: number;
}

async function snapshot(page: Page): Promise<PageSnapshot> {
  return page.evaluate(() => {
    const text = (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 2000);
    return {
      loc: location.origin + location.pathname,
      text,
      inputs: document.querySelectorAll("input, select, textarea").length,
      dialogs: document.querySelectorAll('[role="dialog"], dialog[open]').length,
    };
  });
}

/** What actually happened: address, then a new field or dialog, then text, else nothing. */
export function whatHappened(before: PageSnapshot, after: PageSnapshot): Expect {
  if (before.loc !== after.loc) return "new page";
  if (after.dialogs > before.dialogs || after.inputs > before.inputs) return "asks for input";
  if (before.text !== after.text) return "new content";
  return "stays here";
}

/** Wait for the page to settle: network idle or no DOM change for 500 ms, capped at 3 s. */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle", { timeout: 1000 }).catch(() => {});
  const start = Date.now();
  try {
    await page.evaluate(() => {
      const g = globalThis as unknown as { __pebbleMutations?: number; __pebbleStop?: () => void };
      g.__pebbleMutations = 0;
      const obs = new MutationObserver(() => {
        g.__pebbleMutations = (g.__pebbleMutations ?? 0) + 1;
      });
      obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
      g.__pebbleStop = () => obs.disconnect();
    });
    let lastCount = -1;
    let lastChange = Date.now();
    while (Date.now() - start < SETTLE_CAP_MS) {
      await page.waitForTimeout(100);
      const count = await page
        .evaluate(() => (globalThis as unknown as { __pebbleMutations?: number }).__pebbleMutations ?? 0)
        .catch(() => -1);
      if (count !== lastCount) {
        lastCount = count;
        lastChange = Date.now();
      } else if (Date.now() - lastChange >= QUIET_MS) {
        break;
      }
    }
    await page
      .evaluate(() => (globalThis as unknown as { __pebbleStop?: () => void }).__pebbleStop?.())
      .catch(() => {});
  } catch {
    // A page that forbids observers just falls through to the cap.
  }
}

function actionKey(a: StepAnswer["action"]): string {
  return `${a.kind}:${a.target ?? ""}:${a.text ?? ""}`;
}

function actionSummary(a: StepAnswer["action"], marks: Mark[], actual: Expect): string {
  const mark = a.target ? marks[a.target - 1] : undefined;
  const label = mark ? `"${mark.label}"` : "";
  switch (a.kind) {
    case "click":
      return `clicked ${a.target ?? "?"} ${label} -> ${actual}`;
    case "type":
      return `typed "${(a.text ?? "").slice(0, 40)}" into ${a.target ?? "?"} ${label} -> ${actual}`;
    case "scroll":
      return `scrolled -> ${actual}`;
    case "back":
      return `went back -> ${actual}`;
    default:
      return `${a.kind} -> ${actual}`;
  }
}

async function performAction(page: Page, a: StepAnswer["action"], marks: Mark[]): Promise<void> {
  const mark = a.target ? marks[a.target - 1] : undefined;
  switch (a.kind) {
    case "click":
      if (!mark) return;
      await page.locator(mark.selector).first().click({ timeout: 4000 }).catch(() => {});
      return;
    case "type":
      if (!mark) return;
      // Fill the field; single-line inputs get Enter so searches actually run.
      await page
        .locator(mark.selector)
        .first()
        .fill(a.text ?? "", { timeout: 4000 })
        .catch(() => {});
      await page.keyboard.press("Enter").catch(() => {});
      return;
    case "scroll":
      await page.mouse.wheel(0, 600).catch(() => {});
      return;
    case "back":
      await page.goBack({ timeout: 5000 }).catch(() => {});
      return;
    default:
      return;
  }
}

/**
 * A browser that died or stalled is nobody's confusion. A Playwright timeout
 * (a screenshot stuck on a page that never settles) counts too: it once threw
 * out of one visit and failed a whole run of 23 problems.
 */
export function isBrowserCrash(err: unknown): boolean {
  if (err instanceof Error && err.name === "TimeoutError") return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /target page, context or browser has been closed|browser has been closed|page crashed|target closed|context closed/i.test(
    msg,
  );
}

export interface VisitOptions {
  handle: RunHandle;
  tester: Tester;
  /** CSS/JS injected on every page load; used by fix retests. */
  initScript?: string;
  /** Retest mode: no run events, no state changes; the caller reads the outcome. */
  quiet?: boolean;
}

export interface VisitResult {
  outcome: Outcome | "left";
  end: VisitEnd;
  steps: number;
  surprises: number;
  problems: { screenId: string; title: string; selector?: string }[];
}

export async function runVisit(opts: VisitOptions): Promise<VisitResult> {
  const { handle, tester } = opts;
  const quiet = opts.quiet ?? false;
  let browser: PageHandle | null = null;
  let steps = 0;
  let surprises = 0;
  let end: VisitEnd = "steps";
  const summaries: string[] = [];
  const problems: VisitResult["problems"] = [];

  try {
    browser = await newPage(tester.situations, opts.initScript);
    const { page, device } = browser;
    const size = VIEWPORTS[device];
    let dialogNote = "";

    if (!quiet) emit(handle, { t: "tester.status", testerId: tester.id, status: "running" });
    page.on("dialog", async (d) => {
      dialogNote = `a pop-up box ("${d.message().slice(0, 40)}") appeared and was closed`;
      await d.dismiss().catch(() => {});
    });

    await goto(page, handle.appUrl);
    let prevScreenId: string | null = null;
    let lastKey = "";
    let repeats = 1;

    while (true) {
      if (!quiet && handle.stopRequested) {
        end = "stop";
        break;
      }
      if (steps >= MAX_STEPS) {
        end = "steps";
        break;
      }
      steps += 1;

      if (!quiet) {
        prevScreenId = await noteScreen(handle, page, tester.id, device, prevScreenId);
      } else {
        prevScreenId = screenIdOf(page.url());
      }

      const before = await snapshot(page);
      const { marks, png, clean } = await collectMarks(page, tester.situations);
      const scrollY = await page.evaluate(() => window.scrollY).catch(() => 0);
      const cover = tester.situations.includes("new");
      const stepText = [
        `Step ${steps} of ${MAX_STEPS}.`,
        ...(summaries.length > 0
          ? ["Earlier steps (oldest first):", ...summaries.slice(-MAX_SUMMARIES).map((s) => `- ${s}`)]
          : []),
        ...(dialogNote ? [`Note: ${dialogNote}.`] : []),
        `Elements on screen:`,
        elementListText(marks, cover),
        "What is your next step?",
      ].join("\n");
      dialogNote = "";

      const answer = (
        await callModel({
          system: systemPrompt(tester),
          parts: [stepText, { png }],
          schema: StepAnswerSchema,
          schemaName: "tester-step",
          affinity: tester.id,
        })
      ).value;
      if (!quiet) emit(handle, { t: "usage", usage: getUsage() });

      const a = answer.action;
      const mark = a.target ? marks[a.target - 1] : undefined;
      const pointer =
        mark && (a.kind === "click" || a.kind === "type")
          ? {
              x: mark.rect.x + mark.rect.w / 2,
              y: mark.rect.y + mark.rect.h / 2,
              clicked: a.kind === "click",
            }
          : undefined;

      let frameCapture: Capture | undefined;
      if (!quiet) {
        frameCapture = saveCapture(handle, `${tester.id}-s${steps}`, clean, size.width, size.height, device);
        emit(handle, {
          t: "tester.frame",
          testerId: tester.id,
          step: steps,
          maxSteps: MAX_STEPS,
          screenId: prevScreenId ?? screenIdOf(page.url()),
          capture: frameCapture,
          ...(pointer ? { pointer } : {}),
          thought: answer.thought,
        });
      }

      if (answer.problem) {
        const pMark = answer.problem.target ? marks[answer.problem.target - 1] : mark;
        const screenId = prevScreenId ?? screenIdOf(page.url());
        problems.push({
          screenId,
          title: answer.problem.title,
          ...(pMark ? { selector: pMark.selector } : {}),
        });
        if (!quiet) {
          const report: ProblemReport = {
            screenId,
            title: answer.problem.title,
            severity: answer.problem.severity,
            testerId: tester.id,
            ...(pMark ? { selector: pMark.selector, rect: pMark.rect } : {}),
            ...(pointer ? { pointer: { x: pointer.x, y: pointer.y } } : {}),
            quote: answer.problem.quote,
            fixKind: answer.problem.fixKind,
            fixText: answer.problem.fixText,
            ...(answer.problem.replacementText ? { replacementText: answer.problem.replacementText } : {}),
            ...(frameCapture ? { view: { capture: frameCapture, scrollY, situations: [...tester.situations] } } : {}),
          };
          const { finding } = handle.findings.upsert(report);
          emit(handle, { t: "problem.upsert", finding });
        }
      }

      if (a.kind === "done") {
        end = "done";
        break;
      }
      if (a.kind === "leave") {
        end = "leave";
        break;
      }

      await performAction(page, a, marks);
      await settle(page);
      const after = await snapshot(page).catch(() => before);
      const actual = whatHappened(before, after);
      if (actual !== answer.expect) surprises += 1;
      const key = actionKey(a);
      if (key === lastKey) repeats += 1;
      else repeats = 1;
      lastKey = key;
      summaries.push(actionSummary(a, marks, actual));

      if (surprises >= MAX_SURPRISES) {
        end = "surprises";
        break;
      }
      if (repeats >= MAX_REPEATS) {
        end = "repeats";
        break;
      }
    }
  } catch (err) {
    if (isBrowserCrash(err) || (browser !== null && browser.page.isClosed())) {
      console.error(`[pebble] tester ${tester.id} left after a browser problem:`, err instanceof Error ? err.message : String(err), browser !== null && browser.page.isClosed() ? "(page closed)" : "");
      // A crashed browser is nobody's confusion: the tester left early, uncounted.
      if (!quiet) emit(handle, { t: "tester.status", testerId: tester.id, status: "left" });
      return { outcome: "left", end: "steps", steps, surprises, problems };
    }
    if (err instanceof ModelReplyError) {
      // One garbled reply ends this visit early, uncounted, not the whole run.
      console.error(`[pebble] tester ${tester.id} left early:`, err.message);
      if (!quiet) emit(handle, { t: "tester.status", testerId: tester.id, status: "left" });
      return { outcome: "left", end: "steps", steps, surprises, problems };
    }
    throw err;
  } finally {
    if (browser !== null) await browser.context.close().catch(() => {});
  }

  const outcome = decideOutcome(end, surprises, steps);
  if (!quiet) {
    emit(handle, { t: "tester.status", testerId: tester.id, status: outcome });
    handle.testerOutcomes.set(tester.id, outcome);
  }
  return { outcome, end, steps, surprises, problems };
}

/** A stable seed for the pebble avatar, drawn from the role. */
export function seedFor(role: string): string {
  return crypto.createHash("sha1").update(role).digest("hex").slice(0, 8);
}
