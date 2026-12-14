import { Player, place, stateWith } from "../shared";
import type { Case } from "../shared";

const K = Player.Kingdom;
const D = Player.Dominion;

const threeSoldiers = [
  place(0, -1, "soldier", D),
  place(1, -2, "soldier", D),
  place(-1, -1, "soldier", D),
];

/** Duels where sheer numbers should win: a single piece loses to a crowd of equal army cost. */
export const MUSCLE: Case[] = [
  [
    "Archer (2) loses to two Soldiers",
    stateWith([place(0, 3, "archer", K), place(0, -1, "soldier", D), place(1, -2, "soldier", D)]),
    D,
  ],
  [
    "Archer (2) shoots a lone Soldier",
    stateWith([place(0, 2, "archer", K), place(0, 0, "soldier", D)]),
    K,
  ],
  [
    "Assassin (3) loses to three Soldiers",
    stateWith([place(0, 3, "assassin", K), ...threeSoldiers]),
    D,
  ],
  ["Witch (3) loses to three Soldiers", stateWith([place(0, 3, "witch", K), ...threeSoldiers]), D],
  [
    "Ghost (3) loses to three Soldiers on an open board",
    stateWith([place(0, 3, "ghost", K), ...threeSoldiers]),
    D,
  ],
  [
    "Assassin (3) + Soldier (1) lose to four Soldiers (equal cost 4)",
    stateWith([
      place(0, 3, "assassin", K),
      place(1, 2, "soldier", K),
      place(0, -1, "soldier", D),
      place(1, -2, "soldier", D),
      place(-1, -1, "soldier", D),
      place(2, -2, "soldier", D),
    ]),
    D,
  ],
];
