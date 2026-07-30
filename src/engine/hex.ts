// Axial coordinate system. Reference: redblobgames.com/grids/hexagons

export interface Hex {
  q: number;
  r: number;
}

export function hex(q: number, r: number): Hex {
  return { q, r };
}

export function equals(a: Hex, b: Hex): boolean {
  return a.q === b.q && a.r === b.r;
}

export function add(a: Hex, b: Hex): Hex {
  return { q: a.q + b.q, r: a.r + b.r };
}

export function subtract(a: Hex, b: Hex): Hex {
  return { q: a.q - b.q, r: a.r - b.r };
}

export function length(h: Hex): number {
  return (Math.abs(h.q) + Math.abs(h.q + h.r) + Math.abs(h.r)) / 2;
}

export function distance(a: Hex, b: Hex): number {
  return length(subtract(a, b));
}

// The 6 unit directions on a pointy-top hex grid
export const DIRECTIONS: readonly Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function neighbors(h: Hex): Hex[] {
  return DIRECTIONS.map((d) => add(h, d));
}

// All hexes within `radius` steps, excluding the center
export function ring(center: Hex, radius: number): Hex[] {
  if (radius === 0) return [];
  const results: Hex[] = [];
  // Start at the hex `radius` steps in direction 4 from center, then walk all 6 sides
  let h = add(center, { q: DIRECTIONS[4].q * radius, r: DIRECTIONS[4].r * radius });
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < radius; j++) {
      results.push(h);
      h = add(h, DIRECTIONS[i]);
    }
  }
  return results;
}

// All hexes within `radius` steps, including the center
export function range(center: Hex, radius: number): Hex[] {
  const results: Hex[] = [center];
  for (let r = 1; r <= radius; r++) {
    results.push(...ring(center, r));
  }
  return results;
}

// Convert axial hex to pixel center (pointy-top, size = hex radius in px)
export function toPixel(h: Hex, size: number): { x: number; y: number } {
  return {
    x: size * (Math.sqrt(3) * h.q + (Math.sqrt(3) / 2) * h.r),
    y: size * ((3 / 2) * h.r),
  };
}

// Convert pixel to nearest hex (for hit-testing clicks)
export function fromPixel(x: number, y: number, size: number): Hex {
  const q = ((Math.sqrt(3) / 3) * x - (1 / 3) * y) / size;
  const r = ((2 / 3) * y) / size;
  return round({ q, r });
}

function round(h: { q: number; r: number }): Hex {
  const s = -h.q - h.r;
  let rq = Math.round(h.q);
  let rr = Math.round(h.r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - h.q);
  const dr = Math.abs(rr - h.r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}

export function key(h: Hex): string {
  return `${h.q},${h.r}`;
}
