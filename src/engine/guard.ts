/**
 * Guards the start URL: only http/https, and no private or loopback addresses,
 * unless PEBBLE_ALLOW_LOCAL=1 or the URL is this app's own host serving the
 * built-in demo site under /demo-target.
 */
import dns from "node:dns/promises";

export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string };

function isPrivateIPv4(octets: number[]): boolean {
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) // CGNAT range
  );
}

function isPrivateAddress(address: string): boolean {
  if (address === "::1" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80")) {
    return true;
  }
  const m = address.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) return isPrivateIPv4(m.slice(1).map(Number));
  return false;
}

function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  return isPrivateAddress(h);
}

function isLocalName(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h.endsWith(".localhost") || h === "127.0.0.1" || h === "::1";
}

/** The URL points at this app itself, on the demo site path. */
export function isOwnDemoTarget(url: URL, ownHost: string | undefined): boolean {
  if (!ownHost || !url.pathname.startsWith("/demo-target")) return false;
  try {
    const own = new URL(`http://${ownHost}`);
    const samePort = url.port === own.port;
    const bothLocal = isLocalName(url.hostname) && isLocalName(own.hostname);
    return samePort && (url.hostname === own.hostname || bothLocal);
  } catch {
    return false;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

export async function checkStartUrl(raw: string, ownHost: string | undefined): Promise<UrlCheck> {
  let candidate = raw.trim();
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `http://${candidate}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, reason: "That does not look like a link." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "Only http and https links can be tested." };
  }
  if (process.env.PEBBLE_ALLOW_LOCAL === "1") return { ok: true, url };
  if (isOwnDemoTarget(url, ownHost)) return { ok: true, url };
  if (isPrivateHostname(url.hostname)) {
    return { ok: false, reason: "That address is private. Pebble can only test public links." };
  }
  // Resolve the name too: a public-looking host can point inside a network.
  try {
    const answers = await withTimeout(dns.lookup(url.hostname, { all: true }), 3000);
    if (answers && answers.some((a) => isPrivateAddress(a.address))) {
      return { ok: false, reason: "That address is private. Pebble can only test public links." };
    }
  } catch {
    // Unresolvable here: let the browser try; a failure becomes a calm run.failed.
  }
  return { ok: true, url };
}
