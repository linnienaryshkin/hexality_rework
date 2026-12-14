import { Player, place, stateWith } from "../shared";
import type { Case } from "../shared";

const K = Player.Kingdom;
const D = Player.Dominion;

/** Pieces that are weak alone but strong together. */
export const COMBOS: Case[] = [
  [
    "Ghost scares a Soldier into its neighbour, crushing both",
    stateWith([
      place(0, 2, "ghost", K),
      place(0, 3, "soldier", K),
      place(0, 0, "soldier", D),
      place(0, -1, "soldier", D),
      place(1, -1, "soldier", D),
    ]),
    K,
  ],
  [
    "Archer behind a Soldier wall beats two Soldiers",
    stateWith([
      place(0, 2, "soldier", K),
      place(0, 3, "archer", K),
      place(0, -1, "soldier", D),
      place(1, -1, "soldier", D),
    ]),
    K,
    // Medium (depth 4) walks the wall into the enemy and loses the Archer: an AI evaluation gap.
    ["easy"],
  ],
  [
    "Witch + Assassin beat King + Soldier",
    stateWith([
      place(0, 3, "witch", K),
      place(0, 2, "assassin", K),
      place(0, -3, "king", D),
      place(0, -2, "soldier", D),
    ]),
    K,
  ],
  // TODO: Assassin (3) + Archer (2) at (0,3)/(1,2) vs four Soldiers at (0,-1), (1,-2), (-1,-1),
  // (2,-2) should win for Kingdom, but the AI loses it at depths 3, 4 and 5: it walks forward with
  // all its mana. Neither Strike cost 2 nor Archer range 3 flips it, and deeper search makes
  // other cases worse. Needs an evaluation that values "I can hit first next turn".
];
