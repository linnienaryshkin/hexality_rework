import { Hex, equals, key } from "./hex";
import { PlayerId, PIECE_DEFS } from "./pieces";
import { GameState, createMeta, emptyBoard, pieceAt } from "./state";
import { START_HEXES, makePiece, randomArmy } from "./army";
import type { Army } from "./army";
import { PICKUP_SPAWN_BASE, PICKUP_SPAWN_INCREMENT } from "./rules";
import { targetsOf } from "./actions";
import type { Aimed } from "./actions";
import { boardHexes, makeStones, SPECIAL_HEX_KEYS } from "./board";
import { endTurn as endTurnAction, gameStart, pieceSpawn, write } from "./log";
import type { Action, PlayerAction } from "./log";
import { drain, submit } from "./engine";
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

/**
 * Builds a new game: an empty board whose log holds the army setup, one `pieceSpawn` per piece,
 * kings first, then units alternating between the players, and a final `gameStart`. Nothing is processed yet: the
 * pieces appear one by one as the engine steps through the log (`step`/`drain`), and the game
 * starts only at `gameStart`, once all of them are on the board (`meta.started`).
 */
export function createInitialState(): GameState {
  const armies: Army[] = [randomArmy(), randomArmy()];
  const setup: Action[] = [
    pieceSpawn(makePiece("king", 0, 0), START_HEXES[0][0]),
    pieceSpawn(makePiece("king", 1, 0), START_HEXES[1][0]),
  ];
  const most = Math.max(armies[0].units.length, armies[1].units.length);
  for (let i = 0; i < most; i++) {
    for (const owner of [0, 1] as PlayerId[]) {
      const type = armies[owner].units[i];
      if (type) setup.push(pieceSpawn(makePiece(type, owner, i), START_HEXES[owner][i + 1]));
    }
  }
  setup.push(gameStart());

  return {
    board: emptyBoard(makeStones()),
    meta: createMeta(),
    log: write([], ...setup),
    processed: 0,
  };
}

// --- Legal actions ---

/**
 * Legal actions for the piece on `from`, at most one per target hex.
 * Actions are tried in the order of the piece's `actions` list (walk last);
 * once an action claims a hex, later actions skip it.
 */
export function getLegalActions(state: GameState, from: Hex): LegalAction[] {
  const piece = pieceAt(state.board, from);
  if (!state.meta.started || !piece || piece.owner !== state.meta.currentPlayer) return [];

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
