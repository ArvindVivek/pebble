/**
 * Re-record the demo's problem views and fixes against the local Knight School copy:
 *   node --env-file=../.secrets.env --import tsx src/engine/rerecord-demo.ts [--views-only]
 *
 * The demo replays one real run (fixtures/runs/demo). Its testers' words, walks and
 * outcomes stay exactly as recorded. What this script curates by hand is the part a
 * person checks by eye: which element each problem points at, a clean screenshot of
 * it at the tester's device size, the box around it, and a fix that can be tried on
 * a copy of the page. Then it runs the real fix engine for every problem, so each
 * "Try this fix" verdict in the demo comes from the same testers walking the fixed
 * page again with real model calls. Nothing about a verdict is written by hand.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Annotation, Finding, FixKind, RunEvent } from "@/contracts/run";
import { getRun, saveCapture, DEMO_DIR } from "./store";
import { getBrowser, goto, newPage, capture, VIEWPORTS } from "./browser";
import { applyFix } from "./fix";

const RUN_ID = "demo-curate";
const RUN_DIR = path.join(process.cwd(), ".data", "runs", RUN_ID);
const PUBLIC_DIR = path.join(process.cwd(), "public");

interface Curation {
  /** The element the fix changes. */
  selector: string;
  /** The element the box goes around, when it differs from the one the fix changes. */
  boxSelector?: string;
  kind: FixKind;
  text: string;
  replacementText?: string;
}

// One entry per demo problem, keyed by finding id. The fix wording keeps the tester's
// suggestion; replacementText is the exact words the copy of the page gets.
const CURATION: Record<string, Curation> = {
  f3b883121: {
    selector: ".hero .btn-cta",
    kind: "stand-out",
    text: "Make the main 'Book a free trial' button look clearly clickable, with strong color and contrast, so it does not look grayed out.",
  },
  f95d23b74: {
    selector: "main .section-sub",
    kind: "add",
    text: "Add a line about the small group size near the booking form, so parents can check it before they book.",
    replacementText: "Small groups: at most 4 kids with one coach.",
  },
  f40eafc1f: {
    selector: ".lesson-meta",
    kind: "add",
    text: "Show the group size on every lesson card, so parents can compare classes.",
    replacementText: "Up to 6 kids per class",
  },
  f8be79f01: {
    selector: "#name",
    kind: "change",
    text: "Keep the name a parent types, even when they check another page and come back to the form.",
    replacementText: "Sam Rivera",
  },
  ff0415a39: {
    selector: 'label[for="tz"]',
    boxSelector: "#trial-form .field:first-child",
    kind: "change",
    text: "Ask for the time zone in plain words with an example, instead of a bare UTC offset box.",
    replacementText: "Your time zone (for New York, type -5)",
  },
  f503eefe6: {
    selector: ".hero-text p",
    kind: "reword",
    text: "Replace 'ELO-gated cohort' with a plain phrase like 'a small group at your level', and explain rating terms the first time they appear.",
    replacementText: "a small group matched to your skill level",
  },
  f1be4fae: {
    selector: ".lesson-card .level",
    kind: "reword",
    text: 'Replace "U1200" with plain words like "Beginner, no rating needed", so new players know the class is for them.',
    replacementText: "Beginner, no rating needed",
  },
};

function serveStatic(): Promise<http.Server> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://local");
    let file = path.join(PUBLIC_DIR, decodeURIComponent(url.pathname));
    if (!file.startsWith(PUBLIC_DIR)) return void res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      // Redirect like prod does (/demo-target -> /demo-target/index.html): served in place, the page's
      // relative links (book.html) resolve to the site root, 404, and testers report a blank page.
      if (!url.pathname.endsWith("/")) return void res.writeHead(307, { location: `${url.pathname}/index.html` }).end();
      file = path.join(file, "index.html");
    }
    if (!fs.existsSync(file)) return void res.writeHead(404).end();
    const type = file.endsWith(".html") ? "text/html" : file.endsWith(".css") ? "text/css" : file.endsWith(".js") ? "text/javascript" : "application/octet-stream";
    res.writeHead(200, { "content-type": type }).end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

/** Copy the recorded demo into a scratch run whose screens point at the local copy. */
function seedRun(base: string): void {
  fs.rmSync(RUN_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(RUN_DIR, "captures"), { recursive: true });
  const prodRoot = "https://pebble-ashen-zeta.vercel.app/demo-target";
  const log = fs.readFileSync(path.join(DEMO_DIR, "events.jsonl"), "utf8");
  fs.writeFileSync(path.join(RUN_DIR, "events.jsonl"), log.split(prodRoot).join(`${base}/demo-target`));
  const meta = fs.readFileSync(path.join(DEMO_DIR, "meta.json"), "utf8");
  fs.writeFileSync(path.join(RUN_DIR, "meta.json"), meta.split(prodRoot).join(`${base}/demo-target`));
}

/** A clean shot of the problem's screen at the tester's device size, with the box measured from the real element. */
async function curateView(finding: Finding, c: Curation, url: string, handle: NonNullable<ReturnType<typeof getRun>>): Promise<void> {
  const situations = finding.view?.situations ?? [];
  const page = await newPage(situations);
  try {
    await goto(page.page, url);
    const boxSel = c.boxSelector ?? c.selector;
    const measured = await page.page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r0 = el.getBoundingClientRect();
      // Keep the element in the upper part of the screen, with some page above it for context.
      // Fractions of the screenshot (the visual viewport), not innerWidth/innerHeight: see toRect in fix.ts.
      const vw = window.visualViewport?.width ?? window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      const target = Math.max(0, window.scrollY + r0.top - vh * 0.3);
      window.scrollTo(0, r0.top + window.scrollY < vh * 0.6 ? 0 : target);
      const r = el.getBoundingClientRect();
      const pad = 6;
      return {
        scrollY: window.scrollY,
        rect: {
          x: Math.max(0, r.left - pad) / vw,
          y: Math.max(0, r.top - pad) / vh,
          w: (r.width + pad * 2) / vw,
          h: (r.height + pad * 2) / vh,
        },
      };
    }, boxSel);
    if (!measured) throw new Error(`${finding.id}: ${boxSel} not found on ${url}`);
    await page.page.waitForTimeout(150);
    const png = await capture(page.page);
    const size = VIEWPORTS[page.device];
    const cap = saveCapture(handle, `view-${finding.id}`, png, size.width, size.height, page.device);
    if (process.argv.includes("--views-only")) {
      // A check copy with the box drawn into the page, to confirm by eye that it sits on the element.
      await page.page.evaluate((r) => {
        const d = document.createElement("div");
        d.style.cssText = `position:fixed;left:${r.x * visualViewport!.width}px;top:${r.y * visualViewport!.height}px;width:${r.w * visualViewport!.width}px;height:${r.h * visualViewport!.height}px;outline:3px solid red;z-index:99999;pointer-events:none`;
        document.body.appendChild(d);
      }, measured.rect);
      fs.writeFileSync(path.join(RUN_DIR, `check-${finding.id}.png`), await capture(page.page));
    }
    const boxId = `${finding.id}-box`;
    const annotations: Annotation[] = [
      { id: boxId, kind: "box", rect: measured.rect, index: finding.index },
      // The note sits beside the box: the layer places it above or below and aligns it to the box's side.
      { id: `${finding.id}-note`, kind: "note", rect: measured.rect, text: finding.title, testerId: finding.testerIds[0] },
    ];
    finding.selector = c.selector;
    finding.fix = {
      kind: c.kind,
      text: c.text,
      testable: true,
      ...(c.replacementText ? { replacementText: c.replacementText } : {}),
    };
    finding.view = { capture: cap, scrollY: measured.scrollY, situations: [...situations] };
    finding.annotations = annotations;
  } finally {
    await page.context.close().catch(() => {});
  }
}

/**
 * tsx compiles this script with esbuild's keepNames, which wraps named functions in a
 * `__name(...)` helper. Functions the engine hands to page.evaluate then reference a
 * helper the page does not have, so every page this script opens gets a no-op one.
 * (The Next build does not do this, which is why the app itself needs no such stub.)
 */
async function stubNameHelper(): Promise<void> {
  const browser = await getBrowser();
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args: Parameters<typeof newContext>) => {
    const context = await newContext(...args);
    await context.addInitScript("window.__name = (fn) => fn;");
    return context;
  };
}

async function main(): Promise<void> {
  process.env.PEBBLE_STORE = "fs";
  await stubNameHelper();
  const server = await serveStatic();
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  seedRun(base);
  const handle = getRun(RUN_ID);
  if (!handle) throw new Error("could not load the seeded run");
  const recorded = handle.events.length;

  for (const finding of handle.findings.list) {
    const c = CURATION[finding.id];
    if (!c) throw new Error(`no curation for problem ${finding.id} (${finding.title})`);
    const url = handle.screens.get(finding.screenId)?.url;
    if (!url) throw new Error(`no URL for screen ${finding.screenId}`);
    await curateView(finding, c, url, handle);
    console.log(`curated ${finding.id} #${finding.index} ${finding.fix.kind} scrollY=${finding.view?.scrollY}`);
  }

  // --views-only: stop after the clean shots (in .data/runs/demo-curate) to check them by eye before spending model calls.
  if (process.argv.includes("--views-only")) {
    server.close();
    await (await getBrowser()).close();
    return;
  }

  // Every recorded upsert of a problem now carries the curated view, box and fix.
  const byId = new Map(handle.findings.list.map((f) => [f.id, f]));
  const patched: RunEvent[] = handle.events.slice(0, recorded).map((ev) => {
    if (ev.t !== "problem.upsert") return ev;
    const f = byId.get(ev.finding.id);
    if (!f) return ev;
    return { ...ev, finding: { ...ev.finding, selector: f.selector, fix: f.fix, view: f.view, annotations: f.annotations } };
  });

  // The real fix engine, one problem at a time: After shot, then the same testers walk the fixed copy.
  for (const finding of handle.findings.list) {
    const started = Date.now();
    await applyFix(handle, finding.id);
    const verdict = handle.events.findLast((e) => e.t === "fix.verdict" && e.findingId === finding.id);
    const failed = handle.events.some((e) => e.t === "fix.failed" && e.findingId === finding.id);
    console.log(`fix ${finding.id}: ${failed ? "FAILED" : JSON.stringify(verdict)} in ${Math.round((Date.now() - started) / 1000)}s`);
  }
  const fixEvents = handle.events.slice(recorded);

  // Write the fixtures: same run, curated views; fixes replayed from the real retests.
  const toDemo = (json: string) =>
    json.split(`/api/runs/${RUN_ID}/captures/`).join("/api/runs/demo/captures/").split(`${base}/demo-target`).join("https://pebble-ashen-zeta.vercel.app/demo-target");
  fs.writeFileSync(path.join(DEMO_DIR, "events.jsonl"), patched.map((e) => toDemo(JSON.stringify(e))).join("\n") + "\n");
  fs.writeFileSync(path.join(DEMO_DIR, "fixes.jsonl"), fixEvents.map((e) => toDemo(JSON.stringify(e))).join("\n") + "\n");
  let copied = 0;
  for (const file of fs.readdirSync(path.join(RUN_DIR, "captures"))) {
    if (!/^(view|fix)-.+\.png$/.test(file)) continue;
    fs.copyFileSync(path.join(RUN_DIR, "captures", file), path.join(DEMO_DIR, "captures", file));
    copied += 1;
  }
  console.log(`wrote ${patched.length} events, ${fixEvents.length} fix events, ${copied} captures`);

  server.close();
  await (await getBrowser()).close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
