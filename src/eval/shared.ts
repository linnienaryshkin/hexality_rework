import { applyAction, endTurn } from "../engine/game";
import { key, hex } from "../engine/hex";
import { createMeta } from "../engine/state";
import type { GameState } from "../engine/state";
import { PIECE_DEFS } from "../engine/pieces";
import type { Piece, PieceType, PlayerId } from "../engine/pieces";
import { pickAction } from "../ai/greedy";
import type { Difficulty } from "../ai/greedy";

/** The two sides. Kingdom moves first. */
export const Player = { Kingdom: 0, Dominion: 1 } as const satisfies Record<string, PlayerId>;

/** A piece standing on hex (q, r): an entry for the board map. Ids are made unique by position. */
export type Placed = [hexKey: string, piece: Piece];

export function place(q: number, r: number, type: PieceType, owner: PlayerId): Placed {
  const id = `${owner}-${type}-${q},${r}`;
  return [key(hex(q, r)), { id, type, role: PIECE_DEFS[type].role, owner }];
}

/** A hardcoded start state. Pickups are off (huge cooldown) to stay deterministic. */
export function stateWith(pieces: Placed[], mana = 6): GameState {
  return {
    board: { pieces: new Map(pieces), stones: new Set(), pickup: null },
    meta: {
      ...createMeta(),
      started: true,
      mana: [mana, mana],
      maxMana: [mana, mana],
      pickupCooldown: 1_000_000,
    },
    log: [],
    processed: 0,
  };
}

/**
 * One balance case: a name, a hardcoded start state and the side that should win.
 * `levels` are the AI difficulties it must hold at (default: easy and medium). Narrow it only for
 * a case the AI plays badly at a deeper level, and say why next to the case.
 */
export type Case = [
  name: string,
  state: GameState,
  expected: PlayerId,
  levels?: readonly Difficulty[],
];

export const DEFAULT_LEVELS: readonly Difficulty[] = ["easy", "medium"];

export interface GameResult {
  winner: PlayerId | null;
  /** True if nobody won within `maxTurns`. */
  stalled: boolean;
  turns: number;
}

/** Both sides are played by the AI until someone wins or `maxTurns` turns have passed. */
export function playGame(start: GameState, difficulty: Difficulty, maxTurns = 30): GameResult {
  let state = start;
  while (state.meta.winner === null && state.meta.turn - start.meta.turn < maxTurns) {
    const player = state.meta.currentPlayer;
    const move = pickAction(state, player, difficulty);
    const next = applyAction(state, move);
    // A move the engine rejected must not loop forever: force the turn over.
    state =
      next.processed === state.processed && move.id !== "endTurn"
        ? applyAction(next, endTurn(player))
        : next;
  }
  return {
    winner: state.meta.winner,
    stalled: state.meta.winner === null,
    turns: state.meta.turn - start.meta.turn,
  };
}
