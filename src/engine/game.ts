import { Hex, equals, key } from "./hex";
import { PlayerId, PIECE_DEFS } from "./pieces";
import { GameState, createMeta, emptyBoard, pieceAt } from "./state";
import { START_HEXES, makePiece, randomArmy } from "./army";
import type { Army } from "./army";
import { PICKUP_SPAWN_BASE, PICKUP_SPAWN_INCREMENT } from "./rules";
import { targetsOf } from "./actions";
import type { Aimed } from "./actions";
import { boardHexes, makeStones, SPECIAL_HEX_KEYS } from "./board";
import { endTurn as endTurnAction, place } from "./log";
import type { Action, PlayerAction } from "./log";
import { drain, enqueue, submit } from "./engine";
import type { StepResult } from "./engine";

export interface LegalAction {
  from: Hex;
  to: Hex;
  cost: number;
  actionId: Aimed["id"];
  overlay: "walk" | "attack" | "support" | "hextype";
}

/** The action a click on `h` would trigger, given an already-collapsed action list. */
export function actionAt(actions: LegalAction[], h: Hex): LegalAction | null {
  return actions.find((a) => equals(a.to, h)) ?? null;
}

// --- Board ---

export { CROWN, boardHexes, isOnBoard, TRAMPOLINE_PAIRS, TRAMPOLINE_LANDING_KEYS } from "./board";
export { act, endTurn, read } from "./log";
export type { Action, PlayerAction } from "./log";
export { step, drain, replay, hasPending } from "./engine";
export { TURN_TIME_MS, GRACE_MS, MAX_MANA } from "./rules";
export type { StepResult } from "./engine";
export { exhaustCost } from "./state";
export { ACTIONS, swapPartners } from "./actions";
export type { WinReason } from "./state";

/** Builds a new game. The army setup is the start of the log: one `place` Action per piece. */
export function createInitialState(): GameState {
  const setup: Action[] = [];

  const draft = (army: Army, owner: PlayerId, positions: Hex[]) => {
    setup.push(place(makePiece(army.king, owner, 0), positions[0]));
    army.units.forEach((type, i) => {
      setup.push(place(makePiece(type, owner, i), positions[i + 1]));
    });
  };
  draft(randomArmy(), 0, START_HEXES[0]);
  draft(randomArmy(), 1, START_HEXES[1]);

  const empty: GameState = {
    board: emptyBoard(makeStones()),
    meta: createMeta(),
    log: [],
    processed: 0,
  };
  return enqueue(empty, ...setup);
}

// --- Legal actions ---

/**
 * Legal actions for the piece on `from`, at most one per target hex.
 * Actions are tried in the order of the piece's `actions` list (walk last);
 * once an action claims a hex, later actions skip it.
 */
export function getLegalActions(state: GameState, from: Hex): LegalAction[] {
  const piece = pieceAt(state.board, from);
  if (!piece || piece.owner !== state.meta.currentPlayer) return [];

  const def = PIECE_DEFS[piece.type];
  const actions: LegalAction[] = [];
  const claimed = new Set<string>();
  const claim = (list: LegalAction[]) => {
    for (const a of list) {
      const k = key(a.to);
      if (claimed.has(k)) continue;
      claimed.add(k);
      actions.push(a);
    }
  };

  for (const id of def.actions) claim(targetsOf(state, from, piece, id));

  return actions;
}

// --- Player input ---

/**
 * Writes a player Action and processes it. Invalid or stale input returns the state
 * unchanged (nothing is written or paid). Follow-ups it causes are processed too;
 * use `submit` + `step` instead to play them one at a time (UI).
 */
export function applyAction(state: GameState, action: PlayerAction): GameState {
  const result = submitAction(state, action);
  return result ? drain(result.state) : state;
}

/**
 * Writes a player Action to the log and processes just that entry. Its follow-ups stay pending
 * for `step`/`drain`. An invalid or stale input is still logged, but skipped (nothing changes).
 * Returns null if the game is over or earlier Actions are still pending.
 */
export function submitAction(state: GameState, action: PlayerAction): StepResult | null {
  const prepared =
    action.id === "endTurn" && action.spawn === undefined ? withSpawnRoll(state, action) : action;
  return submit(state, prepared);
}

/** Rolls the pickup spawn for an end turn (the only randomness; the hex goes into the log). */
function withSpawnRoll(state: GameState, action: PlayerAction): PlayerAction {
  const m = state.meta;
  if (action.id !== "endTurn" || state.board.pickup !== null || m.pickupCooldown > 0) return action;
  const chance = PICKUP_SPAWN_BASE + PICKUP_SPAWN_INCREMENT * m.pickupDrought;
  const spawn = Math.random() < chance ? randomEmptyNonSpecialHex(state) : null;
  return spawn ? endTurnAction(action.player, spawn) : action;
}

function randomEmptyNonSpecialHex(state: GameState): Hex | null {
  const candidates = boardHexes().filter((h) => {
    const k = key(h);
    return !SPECIAL_HEX_KEYS.has(k) && !state.board.pieces.has(k);
  });
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function hasAnyLegalAction(state: GameState): boolean {
  for (const [k, piece] of state.board.pieces) {
    if (piece.owner !== state.meta.currentPlayer) continue;
    const [q, r] = k.split(",").map(Number);
    if (getLegalActions(state, { q, r }).length > 0) return true;
  }
  return false;
}
