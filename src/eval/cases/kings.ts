import { Player, place, stateWith } from "../shared";
import type { Case } from "../shared";

const K = Player.Kingdom;
const D = Player.Dominion;

/** Win conditions with kings: the Crown (0,0) rush and regicide. */
export const KINGS: Case[] = [
  [
    "Crown: king 3 hexes away walks onto the Crown within one turn (1+2+3 mana)",
    stateWith([place(0, 3, "king", K), place(0, -4, "king", D)]),
    K,
  ],
  [
    "Crown race: kings equally far, the first mover gets there first",
    stateWith([place(0, 4, "king", K), place(0, -4, "king", D)]),
    K,
  ],
  [
    "Regicide: Assassin strikes the enemy king from range 3",
    stateWith([place(0, 4, "king", K), place(0, 2, "assassin", K), place(0, -1, "king", D)]),
    K,
  ],
  [
    "Regicide: Archer shoots a king that stands in the open at range 2",
    stateWith([place(0, 4, "king", K), place(0, 2, "archer", K), place(0, 0, "king", D)]),
    K,
  ],
  [
    "Regicide: Ghost scares the enemy king into its own Soldier, crushing both",
    stateWith([
      place(0, 4, "king", K),
      place(0, 2, "ghost", K),
      place(0, 0, "king", D),
      place(0, -1, "soldier", D),
    ]),
    K,
  ],
  [
    "Regicide: a Soldier next to the enemy king kills it",
    stateWith([place(0, 4, "king", K), place(0, 0, "soldier", K), place(0, -1, "king", D)]),
    K,
  ],
];
