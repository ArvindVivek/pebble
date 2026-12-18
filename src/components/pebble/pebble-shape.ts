/**
 * Pebble geometry: one stable stone per seed. Seven points around a circle at
 * seeded radii and jittered angles, joined as a closed Catmull-Rom curve,
 * then stretched and rotated. No faces, no age, no gender — stones.
 */

export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeRng(seed: string): () => number {
  let a = hashSeed(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StoneShape {
  /** Closed smooth path inside a 100x100 box, centered at 50,50. */
  path: string;
  /** Extra transform: stretch and rotation. */
  transform: string;
}

export function makeStone(seed: string): StoneShape {
  const rng = makeRng(seed);
  const n = 7;
  const cx = 50;
  const cy = 50;
  const maxR = 38;
  const points: { x: number; y: number }[] = [];
  const angles: number[] = [];
  for (let i = 0; i < n; i++) angles.push((i / n) * Math.PI * 2 + (rng() - 0.5) * (8 * Math.PI) / 180);
  angles.sort((a, b) => a - b);
  for (const angle of angles) {
    const r = maxR * (0.78 + rng() * 0.22);
    points.push({ x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
  }

  // Closed Catmull-Rom through the points, as cubic beziers.
  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    path += ` C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)} ${c2.x.toFixed(2)} ${c2.y.toFixed(2)} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  path += " Z";

  const stretch = 1 + rng() * 0.15;
  const rotate = (rng() - 0.5) * 50;
  const transform = `rotate(${rotate.toFixed(1)} 50 50) translate(50 50) scale(${stretch.toFixed(3)} ${1 / stretch > 0.92 ? 1 : 0.94}) translate(-50 -50)`;
  return { path, transform };
}

/** Mix a hex color toward white (amount > 0) or black (amount < 0). */
export function mixHex(hex: string, amount: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const target = amount >= 0 ? [255, 255, 255] : [0, 0, 0];
  const a = Math.abs(amount);
  const mixed = [r, g, b].map((c, i) => Math.round(c + (target[i] - c) * a));
  return `#${mixed.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/** Seeded pebble speckle positions (fractions of the box). */
export function makeSpeckles(seed: string, count: number): { x: number; y: number; r: number }[] {
  const rng = makeRng(seed + "-speckles");
  return Array.from({ length: count }, () => ({
    x: 30 + rng() * 40,
    y: 30 + rng() * 40,
    r: 1.5 + rng() * 2,
  }));
}
