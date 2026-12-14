import { describe, expect, it } from "vitest";
import { playGame } from "./shared";
import { COMBOS } from "./cases/combos";
import { KINGS } from "./cases/kings";
import { MIRROR } from "./cases/mirror";
import { MUSCLE } from "./cases/muscle";

// Balance gate. When a case fails, a rule number (cost, range, ...) probably needs tuning:
// change it in the engine, never edit the expectation just to make the gate pass.
// To add a category, create src/eval/cases/<category>.ts and list it here.
// TODO: stones and trampoline cases, side-swapped runs
const CATEGORIES = { muscle: MUSCLE, mirror: MIRROR, combos: COMBOS, kings: KINGS };

for (const [category, cases] of Object.entries(CATEGORIES)) {
  describe(`balance: ${category}`, () => {
    it.each(cases)("%s", (_name, state, expected) => {
      const result = playGame(state, "medium");
      expect(result.stalled).toBe(false);
      expect(result.winner).toBe(expected);
    });
  });
}
