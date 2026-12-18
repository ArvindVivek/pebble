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

const URL = "http://pebble.test/";

let standOut: PageHandle;
let remove: PageHandle;
let reword: PageHandle;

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
});

afterAll(async () => {
  if (!hasChromium) return;
  await standOut.context.close();
  await remove.context.close();
  await reword.context.close();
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
});
