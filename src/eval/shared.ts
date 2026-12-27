import {
  EMPTY_BOARD,
  PLAYER_ACTORS,
  GAME_ACTOR,
  endTurn,
  standardMap,
  write,
} from "../engine/game";
import { hex, key } from "../engine/hex";
import type { ActorId, Board, BoardPiece, Cell, GameConfig } from "../engine/model";
import type { PieceType } from "../engine/pieces";
import { pickAction } from "../ai/greedy";
import type { Difficulty } from "../ai/greedy";

/** The two sides. Kingdom moves first. */
export const Player = {
  Kingdom: PLAYER_ACTORS[0],
  Dominion: PLAYER_ACTORS[1],
} as const satisfies Record<string, ActorId>;

/** A piece standing on the board. Ids are made unique by position. */
export type Placed = BoardPiece;

export function place(q: number, r: number, type: PieceType, owner: ActorId): Placed {
  return {
    id: `${owner}-${type}-${q},${r}`,
    type,
    owner,
    hex: hex(q, r),
    exhausted: 0,
  };
}

export interface EvalState {
  board: Board;
  config: GameConfig;
}

/** A hardcoded start state on a stone-free standard map (crown + trampolines). Pickups disabled. */
export function stateWith(pieces: Placed[], mana = 6): EvalState {
  const hexes: Record<string, Cell> = {};
  for (const c of standardMap()) {
    hexes[key(c.hex)] = c.type === "stone" ? { hex: c.hex, type: "plain" } : c;
  }

  const pieceMap: Record<string, BoardPiece> = {};
  for (const p of pieces) {
    pieceMap[p.id] = p;
  }

  const config: GameConfig = {
    startMana: mana,
    maxMana: mana,
    turnMs: null,
    onTimeout: "endTurn",
  };

  const board: Board = {
    ...EMPTY_BOARD,
    phase: "playing",
    hexes,
    pieces: pieceMap,
    actors: {
      [GAME_ACTOR]: {
        id: GAME_ACTOR,
        mana: 0,
        turns: 0,
        spawner: { cooldown: 1_000_000, drought: 0 },
      },
      [PLAYER_ACTORS[0]]: { id: PLAYER_ACTORS[0], mana, turns: 1 },
      [PLAYER_ACTORS[1]]: { id: PLAYER_ACTORS[1], mana, turns: 1 },
    },
    actorTurn: PLAYER_ACTORS[0],
  };

  return { board, config };
}

/**
 * One balance case: a name, a hardcoded start state and the side that should win.
 * `levels` are the AI difficulties it must hold at (default: easy and medium). Narrow it only for
 * a case the AI plays badly at a deeper level, and say why next to the case.
 */
export type Case = [
  name: string,
  state: EvalState,
  expected: ActorId,
  levels?: readonly Difficulty[],
];

export const DEFAULT_LEVELS: readonly Difficulty[] = ["easy", "medium"];

export interface GameResult {
  winner: ActorId | null;
  /** True if nobody won within `maxTurns`. */
  stalled: boolean;
  turns: number;
}

/** Both sides are played by the AI until someone wins or `maxTurns` turns have passed. */
export function playGame(start: EvalState, difficulty: Difficulty, maxTurns = 30): GameResult {
  const ctx = { config: start.config, now: 0, rng: () => 0.99 };
  let board = start.board;
  let turns = 0;

  while (board.phase === "playing" && board.winner === null && turns < maxTurns) {
    const actor = board.actorTurn ?? PLAYER_ACTORS[0];
    const move = pickAction(board, start.config, actor, difficulty);
    const res = write(board, { by: actor, action: move }, ctx);
    if (!res && move.id !== "endTurn") {
      const ended = write(board, { by: actor, action: endTurn() }, ctx);
      board = ended ? ended.board : board;
      turns++;
    } else if (res) {
      if (move.id === "endTurn") turns++;
      board = res.board;
    } else {
      break;
    }
  }

  return {
    winner: board.winner,
    stalled: board.winner === null,
    turns,
  };
}
