import { hex } from "./hex";
import type { Hex } from "./hex";
import { HERO_TYPES, MINION_TYPES, PIECE_DEFS } from "./pieces";
import type { HeroType, KingType, MinionType, Piece, PieceType, PlayerId } from "./pieces";
import { UNIT_BUDGET } from "./rules";

/** One player's piece group: the king, up to one of each hero, and minions filling the budget. */
export interface Army {
  king: KingType;
  units: (HeroType | MinionType)[];
}

/** Every combination of heroes plus minions that exactly fills the unit budget. */
function validArmies(): (HeroType | MinionType)[][] {
  const heroSubsets: HeroType[][] = [[]];
  for (const hero of HERO_TYPES) {
    const len = heroSubsets.length;
    for (let i = 0; i < len; i++) heroSubsets.push([...heroSubsets[i], hero]);
  }

  const fill = (budget: number, from: number): MinionType[][] => {
    if (budget === 0) return [[]];
    const out: MinionType[][] = [];
    for (let i = from; i < MINION_TYPES.length; i++) {
      const cost = PIECE_DEFS[MINION_TYPES[i]].armyCost;
      if (cost > budget) continue;
      for (const rest of fill(budget - cost, i)) out.push([MINION_TYPES[i], ...rest]);
    }
    return out;
  };

  const results: (HeroType | MinionType)[][] = [];
  for (const heroes of heroSubsets) {
    const heroCost = heroes.reduce((s, h) => s + PIECE_DEFS[h].armyCost, 0);
    if (heroCost > UNIT_BUDGET) continue;
    for (const minions of fill(UNIT_BUDGET - heroCost, 0)) {
      if (heroes.length + minions.length > 0) results.push([...heroes, ...minions]);
    }
  }
  return results;
}

let cachedArmies: (HeroType | MinionType)[][] | null = null;

/** A random valid army. The only randomness of setup; the result is written to the log. */
export function randomArmy(): Army {
  cachedArmies ??= validArmies();
  const units = cachedArmies[Math.floor(Math.random() * cachedArmies.length)];
  return { king: "king", units: [...units] };
}

export function makePiece(type: PieceType, owner: PlayerId, index: number): Piece {
  return { id: `${owner}-${type}-${index}`, type, role: PIECE_DEFS[type].role, owner };
}

// Starting hexes: king + up to 7 units per player in a symmetric fan. Never on a stone.
export const START_HEXES: [Hex[], Hex[]] = [
  [hex(0, 3), hex(-1, 3), hex(1, 2), hex(-2, 3), hex(2, 1), hex(-3, 4), hex(3, 1), hex(-3, 3)],
  [
    hex(0, -3),
    hex(1, -3),
    hex(-1, -2),
    hex(2, -3),
    hex(-2, -1),
    hex(3, -4),
    hex(-3, -1),
    hex(3, -3),
  ],
];
