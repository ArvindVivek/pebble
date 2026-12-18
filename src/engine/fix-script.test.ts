import fs from "node:fs";
import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Finding } from "@/contracts/run";
import { fixInitScript } from "@/lib/fix-script";
import { newPage, type PageHandle } from "./browser";

// Browser-backed: skipped when Playwright's Chromium is not installed here.
const hasChromium = fs.existsSync(chromium.executablePath());

const HTML = `<!doctype html>
<html><head><title>Demo shop</title></head>
<body>
  <a id="cta" href="/book" style="background:#e8e6e1">Book</a>
</body></html>`;

const REWORD_HTML = `<!doctype html>
<html><head><title>Knight School</title></head>
<body>
  <header><a id="logo" href="/">Knight School</a></header>
  <p>Join an ELO-gated cohort today.</p>
</body></html>`;

const REWORD_FINDING = {
  selector: "#logo",
  quotes: [{ testerId: "t", text: "Join an ELO-gated cohort today." }],
  fix: {
    kind: "reword",
    text: "Replace 'ELO-gated cohort' with a plain phrase like 'a small group at your level', and explain rating terms the first time they appear.",
    replacementText: "a small group matched to your skill level",
  },
} as unknown as Finding;

const FORM_HTML = `<!doctype html>
<html><head><title>Book</title></head>
<body>
  <ul><li class="meta">50 min</li><li class="meta">60 min</li></ul>
  <label id="tz-label" for="tz">Timezone offset (UTC±)</label>
  <input id="name" type="text">
</body></html>`;

const URL = "http://pebble.test/";

let standOut: PageHandle;
let remove: PageHandle;
let reword: PageHandle;
let add: PageHandle;
let change: PageHandle;
let keep: PageHandle;

beforeAll(async () => {
  if (!hasChromium) return;
  standOut = await newPage(
    [],
    fixInitScript({ selector: "#cta", fix: { kind: "stand-out", text: "x" } } as unknown as Finding),
  );
  await standOut.page.route(URL, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
  remove = await newPage(
    [],
    fixInitScript({ selector: "#cta", fix: { kind: "remove", text: "x" } } as unknown as Finding),
  );
  await remove.page.route(URL, (r) => r.fulfill({ contentType: "text/html", body: HTML }));
  reword = await newPage([], fixInitScript(REWORD_FINDING));
  await reword.page.route(URL, (r) => r.fulfill({ contentType: "text/html", body: REWORD_HTML }));
  add = await newPage(
    [],
    fixInitScript({ selector: ".meta", fix: { kind: "add", text: "x", replacementText: "Up to 6 kids" } } as unknown as Finding),
  );
  await add.page.route(URL, (r) => r.fulfill({ contentType: "text/html", body: FORM_HTML }));
  change = await newPage(
    [],
    fixInitScript({ selector: "#tz-label", fix: { kind: "change", text: "x", replacementText: "Your time zone" } } as unknown as Finding),
  );
  await change.page.route(URL, (r) => r.fulfill({ contentType: "text/html", body: FORM_HTML }));
  keep = await newPage(
    [],
    fixInitScript({ selector: "#name", fix: { kind: "change", text: "x", replacementText: "Sam" } } as unknown as Finding),
  );
  await keep.page.route(URL, (r) => r.fulfill({ contentType: "text/html", body: FORM_HTML }));
});

afterAll(async () => {
  if (!hasChromium) return;
  await standOut.context.close();
  await remove.context.close();
  await reword.context.close();
  await add.context.close();
  await change.context.close();
  await keep.context.close();
});

describe.skipIf(!hasChromium)("fix init script", () => {
  test("stand-out applies to the page", async () => {
    await standOut.page.goto(URL);
    const bg = await standOut.page.locator("#cta").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).toBe("rgb(140, 155, 255)");
  });

  test("remove hides the element", async () => {
    await remove.page.goto(URL);
    const display = await remove.page.locator("#cta").evaluate((el) => getComputedStyle(el).display);
    expect(display).toBe("none");
  });

  test("reword replaces the quoted phrase, not the selector element", async () => {
    await reword.page.goto(URL);
    expect(await reword.page.locator("#logo").textContent()).toBe("Knight School");
    expect(await reword.page.locator("p").textContent()).toBe(
      "Join an a small group matched to your skill level today.",
    );
  });

  test("add puts the line after every match, once", async () => {
    await add.page.goto(URL);
    await add.page.waitForTimeout(50);
    expect(await add.page.locator("[data-pebble-fix]").allTextContents()).toEqual(["Up to 6 kids", "Up to 6 kids"]);
  });

  test("change rewrites the element's text", async () => {
    await change.page.goto(URL);
    expect(await change.page.locator("#tz-label").textContent()).toBe("Your time zone");
  });

  test("change on a form field keeps what was typed across page loads", async () => {
    await keep.page.goto(URL);
    await keep.page.locator("#name").fill("Sam Rivera");
    await keep.page.goto(URL);
    expect(await keep.page.locator("#name").inputValue()).toBe("Sam Rivera");
  });
});
