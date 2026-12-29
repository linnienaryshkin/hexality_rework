// Pure hex grid layout and coordinate conversion utilities

export interface HexLayout {
  size: number;
  originX: number;
  originY: number;
}

export interface HexPosition {
  x: number;
  y: number;
  q: number;
  r: number;
}

// Pointy-top hexagon rendering (matching engine/hex.ts axial coords)
const SQRT3 = Math.sqrt(3);

export function calculateHexPosition(q: number, r: number, layout: HexLayout): HexPosition {
  const x = layout.size * (SQRT3 * q + (SQRT3 / 2) * r);
  const y = layout.size * ((3 / 2) * r);

  return {
    x: layout.originX + x,
    y: layout.originY + y,
    q,
    r,
  };
}

export function pixelToHex(x: number, y: number, layout: HexLayout): HexPosition | null {
  const relX = x - layout.originX;
  const relY = y - layout.originY;

  // Convert pixel coords back to hex coords (approximate due to rounding)
  const q = ((SQRT3 / 3) * relX - (1 / 3) * relY) / layout.size;
  const r = ((2 / 3) * relY) / layout.size;

  // Round to nearest hex
  const qRound = Math.round(q);
  const rRound = Math.round(r);
  const s = -q - r;
  const sRound = Math.round(s);
  const qDiff = Math.abs(qRound - q);
  const rDiff = Math.abs(rRound - r);
  const sDiff = Math.abs(sRound - s);
  let nearestQ = qRound;
  let nearestR = rRound;
  if (qDiff > rDiff && qDiff > sDiff) nearestQ = -nearestR - sRound;
  else if (rDiff > sDiff) nearestR = -nearestQ - sRound;

  return {
    x: relX,
    y: relY,
    q: nearestQ,
    r: nearestR,
  };
}

export function hexDistance(q1: number, r1: number, q2: number, r2: number): number {
  const s1 = -q1 - r1;
  const s2 = -q2 - r2;
  return (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(s1 - s2)) / 2;
}

// Get vertices of a pointy-top hex for SVG/canvas drawing
export function getHexVertices(
  centerX: number,
  centerY: number,
  size: number
): Array<[number, number]> {
  const vertices: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i + Math.PI / 6;
    vertices.push([centerX + size * Math.cos(angle), centerY + size * Math.sin(angle)]);
  }
  return vertices;
}

export function formatHexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseHexKey(key: string): { q: number; r: number } | null {
  const [qStr, rStr] = key.split(",");
  const q = parseInt(qStr, 10);
  const r = parseInt(rStr, 10);
  if (isNaN(q) || isNaN(r)) return null;
  return { q, r };
}
