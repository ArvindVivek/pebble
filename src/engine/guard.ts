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

function isPrivateIPv6(address: string): boolean {
  const h = address.toLowerCase();
  if (h === "::" || h === "::1") return true;
  // IPv4-mapped addresses (::ffff:127.0.0.1 or the compressed ::ffff:7f00:1).
  const dotted = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) return isPrivateIPv4(dotted[1].split(".").map(Number));
  const hex = h.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return isPrivateIPv4([hi >> 8, hi & 0xff, lo >> 8, lo & 0xff]);
  }
  const first = parseInt(h.split(":")[0] || "0", 16);
  if (Number.isNaN(first)) return false;
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((first & 0xff00) === 0xff00) return true; // multicast
  return false;
}

function isPrivateAddress(address: string): boolean {
  // Only treat colon-containing values as IPv6: a hostname like "fdic.gov"
  // merely starts with the letters "fd".
  if (address.includes(":")) return isPrivateIPv6(address);
  const m = address.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) return isPrivateIPv4(m.slice(1).map(Number));
  return false;
}

function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  return isPrivateAddress(h);
}

function isLocalName(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.+$/, "");
  return h === "localhost" || h.endsWith(".localhost") || h === "127.0.0.1" || h === "::1";
}

/** The URL points at this app itself, on the demo site path. */
export function isOwnDemoTarget(url: URL, ownHost: string | undefined): boolean {
  if (!ownHost) return false;
  if (url.pathname !== "/demo-target" && !url.pathname.startsWith("/demo-target/")) return false;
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
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(null), ms);
    p.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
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
    if (answers === null) {
      // Fail closed: a resolver that stalls must not let a private target slip past.
      return { ok: false, reason: "We could not check where that link points. Please try again." };
    }
    if (answers.some((a) => isPrivateAddress(a.address))) {
      return { ok: false, reason: "That address is private. Pebble can only test public links." };
    }
  } catch {
    // Unresolvable here: let the browser try; a failure becomes a calm run.failed.
  }
  return { ok: true, url };
}
