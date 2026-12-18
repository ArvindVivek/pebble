/**
 * A full believable sample run, played locally by useRun("sample") on a timer
 * at the recorded `at` pace: 8 testers in 2 waves, 5 screens, 4 findings, and
 * one testable fix whose retest turns 1 of 4 into 3 of 4 got through.
 * Captures are the hand-drawn wireframes in public/sample.
 */
import type { Capture, CastingCheck, Finding, RunEvent, Tester } from "@/contracts/run";

export const SAMPLE_APP_URL = "https://chess-lessons.app";

const S = "/sample";
const cap = (file: string, width: number, height: number, device: "desktop" | "phone"): Capture => ({
  src: `${S}/${file}`, src2x: `${S}/${file}`, width, height, device,
});
const desk = (file: string) => cap(file, 1280, 800, "desktop");
const phone = (file: string) => cap(file, 390, 844, "phone");

const testers: Record<string, Tester> = {
  t1: { id: "t1", seed: "skipper", role: "Parent", goal: "Book a first lesson for their kid tonight", situations: ["phone"], wave: 1, castReason: "This page has no phone layout" },
  t2: { id: "t2", seed: "bishops-end", role: "Club player", goal: "Find the tactics lessons and start one", situations: ["knows"], wave: 1, castReason: "Signed up from a club links page" },
  t3: { id: "t3", seed: "quiet-rook", role: "First-timer", goal: "Figure out what this site even offers", situations: ["new"], wave: 1, castReason: "3 unexplained words on the home page" },
  t4: { id: "t4", seed: "tab-order", role: "Teacher", goal: "Book a group lesson using the keyboard only", situations: ["keyboard"], wave: 1, castReason: "Tab order skips the sign-up link" },
  t5: { id: "t5", seed: "last-train", role: "Commuter", goal: "Book a lesson before the train arrives", situations: ["phone", "hurry"], wave: 2, castReason: "Casting for a repeat of the phone problems" },
  t6: { id: "t6", seed: "big-print", role: "Grandparent", goal: "Book a lesson for a grandchild", situations: ["zoomed", "slow"], wave: 2, castReason: "The page weighs 4.2 MB — casts for a slow line" },
  t7: { id: "t7", seed: "coachs-book", role: "Coach", goal: "Set up a lesson slot for a student", situations: ["knows"], wave: 2, castReason: "Knows chess sites well already" },
  t8: { id: "t8", seed: "park-bench", role: "Weekend player", goal: "Book a casual lesson for Saturday", situations: ["sunlight"], wave: 2, castReason: "Reading the page outdoors" },
};

const checks: CastingCheck[] = [
  { id: "phone-layout", label: "No phone layout", flagged: true, evidence: "No viewport meta tag; page stays 1280px wide at 390px" },
  { id: "unexplained-words", label: "3 unexplained words", flagged: true, evidence: "Gambit, tempo and engine are never defined" },
  { id: "page-weight", label: "Heavy page", flagged: true, evidence: "Home page is 4.2 MB, mostly a background video" },
  { id: "tab-reach", label: "Tab order skips a link", flagged: true, evidence: "Sign-up sits after the footer in tab order" },
  { id: "contrast", label: "Low-contrast button", flagged: true, evidence: "Start lesson is 1.6:1 against its background" },
];

const screens = {
  home: { id: "home", title: "Home", path: "/", capture: desk("home-desktop.svg"), depth: 0 },
  lessons: { id: "lessons", title: "Lessons", path: "/lessons", capture: desk("lessons-desktop.svg"), depth: 1 },
  "lesson-2": { id: "lesson-2", title: "Lesson 2", path: "/lessons/2", capture: desk("lesson-2-desktop.svg"), depth: 2 },
  signup: { id: "signup", title: "Sign up", path: "/signup", capture: desk("signup-desktop.svg"), depth: 2 },
  done: { id: "done", title: "Booked", path: "/done", capture: desk("done-desktop.svg"), depth: 3 },
};

/** Start button on lesson-2, in fractions of the capture. */
export const START_BUTTON_RECT = { x: 0.585, y: 0.615, w: 0.21, h: 0.085 };

const findings: Record<string, Finding> = {
  f1: {
    id: "f1", index: 1, title: "Tab skips the sign-up link", screenId: "home", severity: "slowed",
    testerIds: ["t4"],
    annotations: [
      { id: "f1-box", kind: "box", rect: { x: 0.845, y: 0.045, w: 0.115, h: 0.05 }, index: 1 },
      { id: "f1-note", kind: "note", rect: { x: 0.62, y: 0.14, w: 0.3, h: 0.06 }, testerId: "t4", text: "I tabbed past it twice." },
    ],
    quotes: [{ testerId: "t4", text: "I tabbed past the sign-up link twice before I found it." }],
    selector: "header nav a[href='/signup']",
    fix: { kind: "change", text: "Move the sign-up link earlier in the tab order", testable: false },
  },
  f2: {
    id: "f2", index: 2, title: "Start button is hard to see", screenId: "lesson-2", severity: "stuck",
    testerIds: ["t1"],
    annotations: [
      { id: "f2-box", kind: "box", rect: START_BUTTON_RECT, index: 2 },
      { id: "f2-tap", kind: "tap", rect: { x: 0.69, y: 0.6575, w: 0, h: 0 } },
      { id: "f2-note", kind: "note", rect: { x: 0.62, y: 0.72, w: 0.32, h: 0.06 }, testerId: "t1", text: "Nothing here to tap." },
    ],
    quotes: [{ testerId: "t1", text: "I can't tell what to press. Nothing here to tap." }],
    selector: "button.start-lesson",
    fix: { kind: "stand-out", text: "Make the Start lesson button high-contrast", testable: true, replacementText: "Start lesson" },
  },
  f3: {
    id: "f3", index: 3, title: "Lesson list hides the prices", screenId: "lessons", severity: "slowed",
    testerIds: ["t2"],
    annotations: [
      { id: "f3-box", kind: "box", rect: { x: 0.55, y: 0.3, w: 0.33, h: 0.44 }, index: 3 },
      { id: "f3-note", kind: "note", rect: { x: 0.57, y: 0.76, w: 0.3, h: 0.06 }, testerId: "t2", text: "No prices anywhere." },
    ],
    quotes: [{ testerId: "t2", text: "No prices anywhere. I had to open every lesson to compare." }],
    fix: { kind: "add", text: "Show the price next to each lesson in the list", testable: false },
  },
  f4: {
    id: "f4", index: 4, title: "Phone field rejects spaces", screenId: "signup", severity: "stuck",
    testerIds: ["t6"],
    annotations: [
      { id: "f4-box", kind: "box", rect: { x: 0.3, y: 0.54, w: 0.4, h: 0.11 }, index: 4 },
      { id: "f4-tap", kind: "tap", rect: { x: 0.5, y: 0.595, w: 0, h: 0 } },
      { id: "f4-note", kind: "note", rect: { x: 0.34, y: 0.68, w: 0.32, h: 0.06 }, testerId: "t6", text: "It won't take my number." },
    ],
    quotes: [{ testerId: "t6", text: "It won't take my phone number with spaces in it." }],
    fix: { kind: "ask", text: "Say which format the phone field wants", testable: false },
  },
};

const withTesters = (id: string, ids: string[], extraQuotes: { testerId: string; text: string }[]): Finding => {
  const f = findings[id];
  const quoteMap = new Map(f.quotes.map((q) => [q.testerId, q.text]));
  for (const q of extraQuotes) quoteMap.set(q.testerId, q.text);
  return { ...f, testerIds: ids, quotes: [...quoteMap.entries()].map(([testerId, text]) => ({ testerId, text })) };
};

const events: RunEvent[] = [];
type WithoutAt<T> = T extends unknown ? Omit<T, "at"> : never;
const push = (at: number, e: WithoutAt<RunEvent>) => events.push({ at, ...e } as RunEvent);
const frame = (
  at: number, testerId: string, step: number, maxSteps: number, screenId: keyof typeof screens,
  capture: Capture, thought?: string, pointer?: { x: number; y: number; clicked: boolean },
) => push(at, { t: "tester.frame", testerId, step, maxSteps, screenId, capture, thought, pointer });
const walk = (at: number, from: string, to: string, testerId: string) =>
  push(at, { t: "edge.walked", from, to, testerId });

// --- Casting (0s - 4.2s): capture, checks, the first wave's cast. ---
push(0, { t: "run.started", runId: "sample", appUrl: SAMPLE_APP_URL, purpose: "Find out why bookings stall", maxTesters: 8 });
push(300, { t: "casting.capture", capture: desk("home-desktop.svg") });
checks.forEach((check, i) => push(700 + i * 350, { t: "casting.check", check }));
["t1", "t2", "t3", "t4"].forEach((id, i) => push(2600 + i * 400, { t: "tester.cast", tester: testers[id] }));
push(4300, { t: "screen.seen", screen: screens.home });

// --- Wave 1 (4.5s - 26s). ---
push(4500, { t: "tester.status", testerId: "t1", status: "running" });
frame(4800, "t1", 1, 4, "home", phone("home-phone.svg"), "Where do I start?", { x: 0.5, y: 0.3, clicked: false });
frame(5200, "t2", 1, 4, "home", screens.home.capture, "Straight to the lessons.");
frame(5600, "t3", 1, 4, "home", screens.home.capture, "So many words here.");
push(6000, { t: "tester.status", testerId: "t3", status: "running" });
frame(6200, "t4", 1, 3, "home", screens.home.capture, "Tabbing through the menu.", { x: 0.85, y: 0.07, clicked: false });
walk(6800, "home", "lessons", "t1");
walk(6900, "home", "lessons", "t2");
walk(7000, "home", "lessons", "t3");
frame(7300, "t1", 2, 4, "lessons", phone("lessons-phone.svg"), "Found the lessons list.");
frame(7700, "t2", 2, 4, "lessons", screens.lessons.capture, "Where are the prices?");
frame(8100, "t3", 2, 4, "lessons", screens.lessons.capture, "Skimming the list.");
push(8400, { t: "screen.seen", screen: screens.lessons });
push(8600, { t: "problem.upsert", finding: findings.f3 });
walk(9200, "home", "signup", "t4");
frame(9500, "t4", 2, 3, "signup", screens.signup.capture, "Found it eventually.", { x: 0.5, y: 0.3, clicked: true });
push(9800, { t: "screen.seen", screen: screens.signup });
walk(10300, "lessons", "lesson-2", "t1");
walk(10400, "lessons", "lesson-2", "t3");
frame(10600, "t1", 3, 4, "lesson-2", phone("lesson-2-phone.svg"), "This looks tappable...", { x: 0.69, y: 0.66, clicked: true });
frame(11000, "t3", 3, 4, "lesson-2", screens["lesson-2"].capture, "Is this the start button?");
push(11300, { t: "screen.seen", screen: screens["lesson-2"] });
walk(11800, "lessons", "signup", "t2");
frame(12100, "t1", 4, 4, "lesson-2", phone("lesson-2-phone.svg"), "Nothing here to tap.", { x: 0.69, y: 0.66, clicked: true });
push(12400, { t: "problem.upsert", finding: findings.f2 });
frame(12700, "t3", 4, 4, "lesson-2", screens["lesson-2"].capture, "I can't tell what to press.", { x: 0.69, y: 0.66, clicked: true });
push(13000, { t: "problem.upsert", finding: withTesters("f2", ["t1", "t3"], [{ testerId: "t3", text: "I can't tell what to press. Is this the start button?" }]) });
push(13200, { t: "usage", usage: { calls: 46, failedCalls: 0, retries: 1, inputTokens: 812_000, cachedTokens: 240_000, outputTokens: 61_000, models: { "glm-4.7": 46 } } });
push(13500, { t: "tester.status", testerId: "t1", status: "stuck" });
frame(13700, "t2", 3, 4, "signup", screens.signup.capture, "Creating an account.");
walk(13900, "lesson-2", "home", "t3"); // went back to look again
push(14300, { t: "tester.status", testerId: "t3", status: "stuck" });
push(14500, { t: "problem.upsert", finding: findings.f1 });
frame(14700, "t4", 3, 3, "signup", screens.signup.capture, "Booked the group room.", { x: 0.5, y: 0.8, clicked: true });
push(15100, { t: "tester.status", testerId: "t4", status: "slowed" });
walk(15400, "signup", "done", "t2");
push(15700, { t: "screen.seen", screen: screens.done });
frame(15900, "t2", 4, 4, "done", screens.done.capture, "Booked the Tuesday slot.", { x: 0.5, y: 0.4, clicked: false });
push(16300, { t: "tester.status", testerId: "t2", status: "through" });
push(26200, { t: "wave.finished", wave: 1, newProblems: 3, hiddenEstimate: null });

// --- Wave 2 (27s - 56s). ---
["t5", "t6", "t7", "t8"].forEach((id, i) => push(27000 + i * 400, { t: "tester.cast", tester: testers[id] }));
push(29500, { t: "tester.status", testerId: "t5", status: "running" });
frame(30000, "t5", 1, 3, "home", phone("home-phone.svg"), "Quick, book a lesson.", { x: 0.5, y: 0.5, clicked: false });
frame(30500, "t6", 1, 3, "home", screens.home.capture, "Waiting for the page...");
frame(31000, "t7", 1, 3, "home", screens.home.capture, "Lessons, directly.");
frame(31500, "t8", 1, 3, "home", screens.home.capture, "Squinting in the sun.", { x: 0.5, y: 0.3, clicked: false });
walk(32200, "home", "lessons", "t5");
walk(32400, "home", "lessons", "t6");
walk(32600, "home", "lessons", "t7");
walk(32800, "home", "lessons", "t8");
frame(33300, "t5", 2, 3, "lessons", phone("lessons-phone.svg"), "The list, finally.");
frame(33800, "t6", 2, 3, "lessons", screens.lessons.capture, "Titles are small.");
frame(34300, "t7", 2, 3, "lessons", screens.lessons.capture, "Where are the prices?");
frame(34800, "t8", 2, 3, "lessons", screens.lessons.capture, "Glare on the list.");
push(35200, { t: "problem.upsert", finding: withTesters("f3", ["t2", "t7"], [{ testerId: "t7", text: "Still no prices. I had to guess which one fits Alex." }]) });
walk(36200, "lessons", "lesson-2", "t5");
walk(36400, "lessons", "lesson-2", "t8");
frame(36800, "t5", 3, 3, "lesson-2", phone("lesson-2-phone.svg"), "The button is invisible.", { x: 0.69, y: 0.66, clicked: true });
frame(37300, "t8", 3, 3, "lesson-2", screens["lesson-2"].capture, "Can't read this button.", { x: 0.69, y: 0.66, clicked: true });
push(37700, { t: "problem.upsert", finding: withTesters("f2", ["t1", "t3", "t5"], [{ testerId: "t5", text: "The button is invisible. I ran out of time." }]) });
walk(38200, "lessons", "signup", "t6");
walk(38400, "lessons", "signup", "t7");
push(39000, { t: "usage", usage: { calls: 94, failedCalls: 1, retries: 2, inputTokens: 1_640_000, cachedTokens: 510_000, outputTokens: 122_000, models: { "glm-4.7": 94 } } });
push(39600, { t: "tester.status", testerId: "t5", status: "stuck" });
frame(40000, "t6", 3, 3, "signup", screens.signup.capture, "Typing my number.", { x: 0.5, y: 0.6, clicked: true });
frame(40400, "t7", 3, 3, "signup", screens.signup.capture, "Signing up Alex.");
push(40900, { t: "problem.upsert", finding: withTesters("f2", ["t1", "t3", "t5", "t8"], [{ testerId: "t8", text: "Can't read the button in the sun. Gave up." }]) });
push(41500, { t: "tester.status", testerId: "t8", status: "stuck" });
frame(42200, "t6", 3, 3, "signup", screens.signup.capture, "It won't take my number.", { x: 0.5, y: 0.6, clicked: true });
push(42700, { t: "problem.upsert", finding: findings.f4 });
push(43400, { t: "tester.status", testerId: "t6", status: "stuck" });
walk(44000, "signup", "done", "t7");
frame(44400, "t7", 3, 3, "done", screens.done.capture, "Booked a slot for Alex.", { x: 0.5, y: 0.4, clicked: false });
push(45000, { t: "tester.status", testerId: "t7", status: "through" });
push(46400, { t: "wave.finished", wave: 2, newProblems: 1, hiddenEstimate: 2 });
push(49000, { t: "usage", usage: { calls: 128, failedCalls: 1, retries: 2, inputTokens: 2_210_000, cachedTokens: 720_000, outputTokens: 165_000, models: { "glm-4.7": 128 } } });
push(52000, {
  t: "run.finished",
  reason: "Hidden-problem estimate met after 2 waves",
  stats: { testers: 8, screens: 5, problems: 4, through: 2, slowed: 1, stuck: 5 },
});

export const SAMPLE_EVENTS: RunEvent[] = events;

/** fix.* events for the one testable fix, played when tryFix is called. `at` is relative to the press. */
export function sampleFixEvents(findingId: string): RunEvent[] {
  if (findingId !== "f2") return [];
  const rel: RunEvent[] = [];
  const at = (ms: number) => 58_000 + ms;
  rel.push({ at: at(0), t: "fix.applying", findingId });
  rel.push({ at: at(2600), t: "fix.applied", findingId, after: desk("lesson-2-fixed-desktop.svg"), changed: START_BUTTON_RECT });
  rel.push({ at: at(4600), t: "retest.result", findingId, testerId: "t1", before: "stuck", after: "through" });
  rel.push({ at: at(6100), t: "retest.result", findingId, testerId: "t5", before: "stuck", after: "through" });
  rel.push({ at: at(7600), t: "retest.result", findingId, testerId: "t8", before: "stuck", after: "slowed" });
  rel.push({ at: at(9100), t: "retest.result", findingId, testerId: "t3", before: "stuck", after: "through" });
  rel.push({ at: at(10600), t: "fix.verdict", findingId, verdict: "helped", through: 3, total: 4 });
  return rel;
}
