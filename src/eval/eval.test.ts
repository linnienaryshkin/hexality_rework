import { describe, expect, it } from "vitest";
import { DEFAULT_LEVELS, playGame } from "./shared";
import { COMBOS } from "./cases/combos";
import { KINGS } from "./cases/kings";
import { MIRROR } from "./cases/mirror";
import { MUSCLE } from "./cases/muscle";

// Balance gate. When a case fails, a rule number (cost, range, ...) probably needs tuning:
// change it in the engine, never edit the expectation just to make the gate pass.
// To add a category, create src/eval/cases/<category>.ts and list it here.
// TODO: stones and trampoline cases
const CATEGORIES = { muscle: MUSCLE, mirror: MIRROR, combos: COMBOS, kings: KINGS };

for (const [category, cases] of Object.entries(CATEGORIES)) {
  describe(`balance: ${category}`, () => {
    it.each(cases)("%s", (_name, state, expected, levels = DEFAULT_LEVELS) => {
      for (const level of levels) {
        const result = playGame(state, level);
        expect(result.stalled, level).toBe(false);
        expect(result.winner, level).toBe(expected);
      }
    });
  });
}
