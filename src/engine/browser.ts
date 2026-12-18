/**
 * One shared Chromium for the whole server; one BrowserContext per tester,
 * shaped by the tester's situations. Desktop default 1280x800, phone 390x844.
 * All captures are PNG at deviceScaleFactor 2.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type { SituationId } from "@/contracts/run";

export interface PageHandle {
  context: BrowserContext;
  page: Page;
  device: "desktop" | "phone";
}

export const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  phone: { width: 390, height: 844 },
} as const;

let browserPromise: Promise<Browser> | null = null;

/**
 * Playwright looks for its browsers under HOME, but HOME can be redirected
 * (sandboxes, service accounts) while the browsers live in the real user's
 * cache. When the default is missing we scan the usual caches and the
 * project's ancestors for a chromium-<version> build, newest first.
 */
function findChromiumExecutable(): string | undefined {
  try {
    if (fs.existsSync(chromium.executablePath())) return undefined; // default works
  } catch {
    // fall through to the scan
  }
  const roots: string[] = [];
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) roots.push(process.env.PLAYWRIGHT_BROWSERS_PATH);
  roots.push(path.join(os.homedir(), "Library/Caches/ms-playwright"));
  let dir = process.cwd();
  for (let i = 0; i < 6 && dir !== path.parse(dir).root; i++) {
    dir = path.dirname(dir);
    roots.push(path.join(dir, "Library/Caches/ms-playwright"));
  }
  for (const root of roots) {
    let versions: string[];
    try {
      versions = fs
        .readdirSync(root)
        .filter((e) => /^chromium-\d+$/.test(e))
        .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)));
    } catch {
      continue;
    }
    for (const version of versions) {
      const base = path.join(root, version);
      const candidates = [
        path.join(base, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
        path.join(base, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
        path.join(base, "chrome-linux", "chrome"),
      ];
      for (const exe of candidates) {
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return undefined;
}

export function getBrowser(): Promise<Browser> {
  browserPromise ??= (async () => {
    const executablePath = findChromiumExecutable();
    return executablePath ? chromium.launch({ executablePath }) : chromium.launch();
  })().catch((err) => {
    browserPromise = null; // a failed launch should not poison later attempts
    throw err;
  });
  return browserPromise;
}

/** Style injected before any page script so zoomed/sunlight apply on every navigation. */
function styleInitScript(css: string): () => void {
  return () => {
    const add = () => {
      const style = document.createElement("style");
      style.setAttribute("data-pebble", "");
      style.textContent = css;
      (document.head ?? document.documentElement).appendChild(style);
    };
    if (document.head) add();
    else document.addEventListener("DOMContentLoaded", add, { once: true });
  };
}

export async function newPage(
  situations: readonly SituationId[],
  initScript?: string,
): Promise<PageHandle> {
  const browser = await getBrowser();
  const phone = situations.includes("phone");
  const device: "desktop" | "phone" = phone ? "phone" : "desktop";
  const context = await browser.newContext({
    viewport: VIEWPORTS[device],
    deviceScaleFactor: 2,
    isMobile: phone,
    hasTouch: phone,
  });
  if (situations.includes("zoomed")) context.addInitScript(styleInitScript("html{zoom:2}"));
  if (situations.includes("sunlight")) {
    // Strong sun washes a screen out; this approximates their view of it.
    context.addInitScript(styleInitScript("html{filter:contrast(.55) brightness(1.25)}"));
  }
  if (initScript) context.addInitScript(initScript);
  const page = await context.newPage();
  if (situations.includes("slow")) {
    // 1.5 Mbps down, 400 ms latency: a bad hotel connection.
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 400,
      downloadThroughput: (1.5 * 1024 * 1024) / 8,
      uploadThroughput: (0.75 * 1024 * 1024) / 8,
    });
  }
  return { context, page, device };
}

/**
 * Open a URL and give the page a moment to exist. Slow testers must not wait for
 * perfection: we continue with whatever loaded when the cap hits.
 */
export async function goto(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 }).catch(() => {});
  await page.waitForLoadState("load", { timeout: 5_000 }).catch(() => {});
}

export async function capture(page: Page): Promise<Buffer> {
  return (await page.screenshot({ type: "png" })) as Buffer;
}
