import { Player, place, stateWith } from "../shared";
import type { Case } from "../shared";

const K = Player.Kingdom;
const D = Player.Dominion;

/** Identical armies facing each other: the side that moves first (Kingdom) should win. */
export const MIRROR: Case[] = [
  [
    "Three Soldiers each",
    stateWith([
      place(-1, 1, "soldier", K),
      place(0, 1, "soldier", K),
      place(1, 0, "soldier", K),
      place(1, -1, "soldier", D),
      place(0, -1, "soldier", D),
      place(-1, 0, "soldier", D),
    ]),
    K,
  ],
  [
    "One Archer each, in range 2 of each other",
    stateWith([place(0, 1, "archer", K), place(0, -1, "archer", D)]),
    K,
  ],
  [
    "One Assassin each, 3 apart",
    stateWith([place(0, 2, "assassin", K), place(0, -1, "assassin", D)]),
    K,
  ],
  [
    "One Ghost each, 2 apart in a line",
    stateWith([place(0, 1, "ghost", K), place(0, -1, "ghost", D)]),
    K,
  ],
];
