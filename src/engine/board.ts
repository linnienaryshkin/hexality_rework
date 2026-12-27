import { equals, hex, key } from "./hex";
import type { Hex } from "./hex";
import type { Cell } from "./model";

// Static board layout. Kept separate from game.ts so the action log and
// action handlers can read it without importing game.ts (circular).

const BOARD_RADIUS = 4;
export const CROWN = hex(0, 0);

export function boardHexes(): Hex[] {
  const results: Hex[] = [];
  for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q++) {
    for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r++) {
      if (Math.abs(q + r) <= BOARD_RADIUS) results.push(hex(q, r));
    }
  }
  return results;
}

export function isOnBoard(h: Hex): boolean {
  return (
    Math.abs(h.q) <= BOARD_RADIUS &&
    Math.abs(h.r) <= BOARD_RADIUS &&
    Math.abs(h.q + h.r) <= BOARD_RADIUS
  );
}

// Symmetric stone pairs
export const STONE_HEXES: Hex[] = [
  hex(-2, 0),
  hex(2, 0),
  hex(-1, 2),
  hex(1, -2),
  hex(2, -4),
  hex(-2, 4),
  hex(0, 2),
  hex(0, -2),
];

// Trampoline pairs: [launch hex, landing hex] — arriving on launch teleports piece to landing
// Two symmetric trampolines, each with their own independent landing hex nearby
export const TRAMPOLINE_PAIRS: [Hex, Hex][] = [
  [hex(-3, 1), hex(0, 1)],
  [hex(3, -1), hex(0, -1)],
];

export const TRAMPOLINE_SOURCES = new Map<string, Hex>(
  TRAMPOLINE_PAIRS.map(([src, dst]) => [key(src), dst])
);

export const TRAMPOLINE_LANDING_KEYS = new Set(TRAMPOLINE_PAIRS.map(([, dst]) => key(dst)));

// All special hex keys — used to filter valid ManaPickup spawn locations
export const SPECIAL_HEX_KEYS = new Set<string>([
  ...STONE_HEXES.map(key),
  key(CROWN),
  ...TRAMPOLINE_PAIRS.flatMap(([src, dst]) => [key(src), key(dst)]),
]);

export function makeStones(): Set<string> {
  return new Set(STONE_HEXES.map(key));
}

const STONE_KEYS = new Set(STONE_HEXES.map(key));

/** Returns the standard radius-4 map as `Cell[]` (plain, stone, crown, and trampoline cells). */
export function standardMap(): Cell[] {
  return boardHexes().map((h) => {
    const k = key(h);
    if (equals(h, CROWN)) {
      return { hex: h, type: "crown" };
    }
    if (STONE_KEYS.has(k)) {
      return { hex: h, type: "stone" };
    }
    const landing = TRAMPOLINE_SOURCES.get(k);
    if (landing) {
      return { hex: h, type: "trampoline", to: landing };
    }
    return { hex: h, type: "plain" };
  });
}
