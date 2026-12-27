import { hex } from "./hex";
import type { Hex } from "./hex";
import type { ActorId, BoardPiece } from "./model";
import { HERO_TYPES, MINION_TYPES, PIECE_DEFS } from "./pieces";
import type { HeroType, KingType, MinionType, PieceType } from "./pieces";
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

/** A random valid army using the provided RNG. */
export function randomArmy(rng: () => number): Army {
  cachedArmies ??= validArmies();
  const idx = Math.min(cachedArmies.length - 1, Math.floor(rng() * cachedArmies.length));
  return { king: "king", units: [...cachedArmies[idx]] };
}

export function makeBoardPiece(type: PieceType, owner: ActorId, index: number, h: Hex): BoardPiece {
  return {
    id: `${owner}-${type}-${index}`,
    type,
    owner,
    hex: h,
    exhausted: 0,
  };
}

// Starting hexes: king + up to 7 units per player in a symmetric fan. Never on a stone.
export const START_HEXES: Record<ActorId, Hex[]> = {
  "1": [hex(0, 3), hex(-1, 3), hex(1, 2), hex(-2, 3), hex(2, 1), hex(-3, 4), hex(3, 1), hex(-3, 3)],
  "2": [
    hex(0, -3),
    hex(1, -3),
    hex(-1, -2),
    hex(2, -3),
    hex(-2, -1),
    hex(3, -4),
    hex(-3, -1),
    hex(3, -3),
  ],
};
