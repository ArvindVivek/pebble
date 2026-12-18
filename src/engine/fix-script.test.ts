import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { Finding } from "@/contracts/run";
import { fixInitScript } from "@/lib/fix-script";
import { newPage, type PageHandle } from "./browser";

const HTML = `<!doctype html>
<html><head><title>Demo shop</title></head>
<body>
  <a id="cta" href="/book" style="background:#e8e6e1">Book</a>
</body></html>`;

const URL = "http://pebble.test/";

let standOut: PageHandle;
let remove: PageHandle;

beforeAll(async () => {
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
});

afterAll(async () => {
  await standOut.context.close();
  await remove.context.close();
});

describe("fix init script", () => {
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
});
