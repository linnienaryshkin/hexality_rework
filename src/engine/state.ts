import { key } from "./hex";
import type { Hex } from "./hex";
import type { Action } from "./log";
import type { Piece, PlayerId } from "./pieces";
import { START_MAX_MANA } from "./rules";
import { PICKUP_COOLDOWN } from "./rules";

/**
 * The board is plain data. It only ever changes through the reducer (see ACTIONS in actions.ts):
 * `board === replay(start, log)`.
 */
export interface Board {
  pieces: Map<string, Piece>;
  stones: Set<string>;
  /** Hex key of the mana pickup, if one is on the board. */
  pickup: string | null;
}

export type WinReason = "crown" | "regicide" | "annihilation";

/** Everything that is not the board: resources, clocks and the result. Not part of the log. */
export interface Meta {
  mana: [number, number];
  maxMana: [number, number];
  exhaustion: Map<string, number>;
  turn: number;
  currentPlayer: PlayerId;
  /** False while the armies are still spawning; no player Action is accepted until true. */
  started: boolean;
  winner: PlayerId | null;
  /** True once `gameEnd` is processed: the game is over and nothing else runs. */
  ended: boolean;
  /** How the game was won: see docs/GAMEDESIGN.md#win-conditions. */
  winReason: WinReason | null;
  pickupCooldown: number;
  pickupDrought: number;
}

export interface GameState {
  board: Board;
  meta: Meta;
  /** Append-only list of Actions. Written to the back, read by offset. */
  log: readonly Action[];
  /** Offset of the next unprocessed log entry; everything before it has been processed. */
  processed: number;
}

/** What the UI renders: the board and its meta, without the journal. */
export type View = Pick<GameState, "board" | "meta">;

export function emptyBoard(stones: Set<string>): Board {
  return { pieces: new Map(), stones, pickup: null };
}

export function createMeta(): Meta {
  return {
    mana: [START_MAX_MANA, START_MAX_MANA],
    maxMana: [START_MAX_MANA, START_MAX_MANA],
    exhaustion: new Map(),
    turn: 0,
    currentPlayer: 0,
    started: false,
    winner: null,
    ended: false,
    winReason: null,
    pickupCooldown: PICKUP_COOLDOWN,
    pickupDrought: 0,
  };
}

// --- Board helpers (pure; the reducer is the only writer of game boards) ---

export function placePiece(board: Board, h: Hex, piece: Piece): Board {
  const pieces = new Map(board.pieces);
  pieces.set(key(h), piece);
  return { ...board, pieces };
}

export function removePiece(board: Board, h: Hex): Board {
  const pieces = new Map(board.pieces);
  pieces.delete(key(h));
  return { ...board, pieces };
}

export function pieceAt(board: Board, h: Hex): Piece | undefined {
  return board.pieces.get(key(h));
}

/** Locate a piece by id. Linear scan: boards hold at most ~16 pieces. */
export function findPiece(board: Board, pieceId: string): { hex: Hex; piece: Piece } | null {
  for (const [k, piece] of board.pieces) {
    if (piece.id === pieceId) {
      const [q, r] = k.split(",").map(Number);
      return { hex: { q, r }, piece };
    }
  }
  return null;
}

// --- Meta helpers ---

/** Cost of an action for a piece that has already taken `exhausted` actions this turn. */
export function exhaustCost(base: number, exhausted: number): number {
  return base * (exhausted + 1);
}

export function exhaustCount(state: GameState, pieceId: string): number {
  let total = 0;
  const prefix = pieceId + ":";
  for (const [k, v] of state.meta.exhaustion) {
    if (k.startsWith(prefix)) total += v;
  }
  return total;
}
