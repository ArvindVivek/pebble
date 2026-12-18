import fs from "node:fs";
import { chromium, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { newPage, type PageHandle } from "./browser";
import { collectMarks, elementListText } from "./marks";

// Browser-backed: skipped when Playwright's Chromium is not installed here.
const hasChromium = fs.existsSync(chromium.executablePath());

const HTML = `<!doctype html>
<html><head><title>Demo shop</title></head>
<body>
  <h1>Demo shop</h1>
  <nav><a href="/" id="home">Home</a> <a href="/lessons">Chess lessons</a></nav>
  <main>
    <p>Pick a lesson and start playing today.</p>
    <a class="primary" href="/start" id="get-started">Get started</a>
    <input placeholder="Search lessons" />
    <button type="button" id="reset">Reset</button>
    <div role="button" id="fake-btn">Fake button</div>
    <div style="cursor:pointer" id="styled-cta"><span>Confirm trial</span></div>
  </main>
  <a href="/hidden" style="display:none">Hidden link</a>
</body></html>`;

let handle: PageHandle;

beforeAll(async () => {
  if (!hasChromium) return;
  handle = await newPage([]);
  await handle.page.setContent(HTML);
});

afterAll(async () => {
  if (!hasChromium) return;
  await handle.context.close();
});

describe("collectMarks overlay cleanup", () => {
  test("takes the numbered overlay off the page when the screenshot fails", async () => {
    const calls: string[] = [];
    const page = {
      evaluate: async (fn: { name: string }) => {
        calls.push(fn.name);
        if (fn.name === "collectInPage") {
          return {
            marks: [{ label: "Home", role: "link", x: 0, y: 0, w: 100, h: 20, selector: "a" }],
            vw: 1000,
            vh: 800,
          };
        }
        return undefined;
      },
      screenshot: async () => {
        calls.push("screenshot");
        // The clean shot works; the marked one fails.
        if (calls.filter((c) => c === "screenshot").length === 2) throw new Error("shot failed");
        return Buffer.from("clean");
      },
    } as unknown as Page;
    await expect(collectMarks(page, [])).rejects.toThrow("shot failed");
    expect(calls).toContain("overlayInPage");
    expect(calls.at(-1)).toBe("removeOverlayInPage");
  });

  test("takes the clean shot people see before drawing the numbered tags", async () => {
    const calls: string[] = [];
    const page = {
      evaluate: async (fn: { name: string }) => {
        calls.push(fn.name);
        if (fn.name === "collectInPage") {
          return { marks: [{ label: "Home", role: "link", x: 0, y: 0, w: 100, h: 20, selector: "a" }], vw: 1000, vh: 800 };
        }
        return undefined;
      },
      screenshot: async () => {
        calls.push("screenshot");
        return Buffer.from(calls.includes("overlayInPage") ? "marked" : "clean");
      },
    } as unknown as Page;
    const { png, clean } = await collectMarks(page, []);
    expect(clean.toString()).toBe("clean");
    expect(png.toString()).toBe("marked");
    expect(calls.indexOf("screenshot")).toBeLessThan(calls.indexOf("overlayInPage"));
  });
});

describe.skipIf(!hasChromium)("set of marks on a small page", () => {
  test("numbers the visible elements in reading order", async () => {
    const { marks } = await collectMarks(handle.page, []);
    const labels = marks.map((m) => m.label);
    expect(labels).toEqual([
      "Home",
      "Chess lessons",
      "Get started",
      "Search lessons",
      "Reset",
      "Fake button",
      "Confirm trial",
    ]);
    expect(marks.map((m) => m.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    // A pointer-cursor div is marked once (not again for its inner span), as a button.
    expect(marks[6].role).toBe("button");
    // Hidden elements are never marked.
    expect(labels).not.toContain("Hidden link");
  });

  test("rects are fractions of the viewport", async () => {
    const { marks } = await collectMarks(handle.page, []);
    for (const m of marks) {
      for (const v of [m.rect.x, m.rect.y, m.rect.w, m.rect.h]) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(1);
      }
    }
  });

  test("every selector maps its number back to exactly one element", async () => {
    const { marks } = await collectMarks(handle.page, []);
    for (const m of marks) {
      const locator = handle.page.locator(m.selector);
      expect(await locator.count(), `selector for "${m.label}"`).toBe(1);
      const text = (await locator.first().textContent()) ?? "";
      if (m.label !== "Search lessons") {
        expect(text.trim()).toContain(m.label);
      }
    }
    // And the overlay is gone after collection.
    expect(await handle.page.locator("#pebble-marks").count()).toBe(0);
  });

  test("the element list lines up numbers, roles and labels", async () => {
    const { marks } = await collectMarks(handle.page, []);
    const lines = elementListText(marks, false).split("\n");
    expect(lines[0]).toBe('1. link "Home"');
    expect(lines[2]).toBe('3. link "Get started"');
    expect(lines[4]).toBe('5. button "Reset"');
    expect(lines[5]).toBe('6. button "Fake button"');
  });

  test("keyboard order keeps only tab-reachable elements", async () => {
    const { marks } = await collectMarks(handle.page, ["keyboard"]);
    const labels = marks.map((m) => m.label);
    // Tab reaches the native controls in DOM order.
    expect(labels).toEqual(["Home", "Chess lessons", "Get started", "Search lessons", "Reset"]);
    // A role=button div without tabindex is invisible to Tab only.
    expect(labels).not.toContain("Fake button");
    expect(labels).not.toContain("Confirm trial");
  });

  test("sunlight drops low-contrast elements", async () => {
    await handle.page.setContent(HTML.replace('<a class="primary"', '<a class="primary" style="color:#eee"'));
    const normal = (await collectMarks(handle.page, [])).marks.map((m) => m.label);
    expect(normal).toContain("Get started");
    const sunlit = (await collectMarks(handle.page, ["sunlight"])).marks.map((m) => m.label);
    expect(sunlit).not.toContain("Get started");
    await handle.page.setContent(HTML);
  });
});
