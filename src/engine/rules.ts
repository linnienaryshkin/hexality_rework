// Numbers of the game rules, in one place. See docs/GAMEDESIGN.md.

/** Mana: each player starts at START_MAX_MANA, gains +1 max per turn up to MAX_MANA. */
export const START_MAX_MANA = 1;
export const MAX_MANA = 6;

/** ManaPickup: mana granted, turns of cooldown after a collect, and the spawn roll. */
export const PICKUP_MANA = 3;
export const PICKUP_COOLDOWN = 3;
export const PICKUP_SPAWN_BASE = 0.25;
export const PICKUP_SPAWN_INCREMENT = 0.25;

/** Army: total army cost of the units (king is free). */
export const UNIT_BUDGET = 7;

/** Turn clock: a turn ends by itself when it runs out. */
export const TURN_TIME_MS = 60 * 1000;
/** Grace period before a turn with no mana or no legal action ends by itself. */
export const GRACE_MS = 3 * 1000;

/** Hard cap on actions processed per `drain`, guarding against trampoline loops. */
export const MAX_QUEUE_ACTIONS = 100;
