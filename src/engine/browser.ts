/**
 * One shared Chromium for the whole server; one BrowserContext per tester,
 * shaped by the tester's situations. Desktop default 1280x800, phone 390x844.
 * All captures are PNG at deviceScaleFactor 2.
 */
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
 * Locally, Playwright's own Chromium. On Vercel (Amazon Linux, no browser
 * installed) a serverless Chromium build ships inside the function and is
 * unpacked to /tmp on first launch.
 */
async function launch(): Promise<Browser> {
  if (process.env.VERCEL !== "1") return chromium.launch();
  const { default: serverless } = await import("@sparticuz/chromium");
  return chromium.launch({
    executablePath: await serverless.executablePath(),
    args: serverless.args,
    headless: true,
  });
}

export function getBrowser(): Promise<Browser> {
  browserPromise ??= launch()
    .then((browser) => {
      // A crashed or killed browser must not be handed out again.
      browser.on("disconnected", () => {
        browserPromise = null;
      });
      return browser;
    })
    .catch((err) => {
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
  try {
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
  } catch (err) {
    // Do not leak a context when page creation or network emulation fails.
    await context.close().catch(() => {});
    throw err;
  }
}

/**
 * Open a URL and give the page a moment to exist. Slow testers must not wait for
 * perfection: we continue with whatever loaded when the cap hits.
 */
export async function goto(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20_000 }).catch(() => {});
  await page.waitForLoadState("load", { timeout: 5_000 }).catch(() => {});
}

// 6 s: normal pages paint well inside it.
const FIRST_SHOT_MS = 6_000;
// 12 s: the old single budget, now for the cheap 1x shot.
const FALLBACK_SHOT_MS = 12_000;

/**
 * A PNG of the page: a crisp 2x shot first. A heavy page that cannot paint at 2x in time
 * (software GL on the server) gets a 1x shot with animations paused instead of ending the visit.
 */
export async function screenshotPng(page: Page): Promise<Buffer> {
  try {
    return (await page.screenshot({ type: "png", timeout: FIRST_SHOT_MS })) as Buffer;
  } catch (err) {
    if (!(err instanceof Error && err.name === "TimeoutError")) throw err;
    return (await page.screenshot({
      type: "png",
      timeout: FALLBACK_SHOT_MS,
      scale: "css",
      animations: "disabled",
    })) as Buffer;
  }
}

export async function capture(page: Page): Promise<Buffer> {
  // Not Playwright's 30s: a page that never settles costs one tester, not the wave.
  return screenshotPng(page);
}
