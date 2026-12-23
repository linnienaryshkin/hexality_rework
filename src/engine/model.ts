/**
 * GAME / LOG / BOARD, as the engine sees them.
 *
 * - GAME (src/api/games.ts) holds the USERs, the `GameConfig`, its LOG and the latest BOARD.
 * - LOG: append-only `LogEntry[]`, ordered by `offset` (gap-free). Each entry is an ACTION
 *   plus the diff it made; an empty diff means it changed nothing (stale, or after the end).
 * - BOARD: only HEXes, PIECEs and ACTORs. It is the fold of every diff in `log[0..offset)`
 *   over `EMPTY_BOARD`; rules only run when an entry is written, never when reading.
 */
import type { Hex } from "./hex";
import type { PieceType } from "./pieces";

/** Milliseconds since epoch (server clock). */
export type Timestamp = number;

/** `"q,r"`, see `key` in hex.ts. */
export type HexKey = string;

// --- ACTORs ---

/**
 * Who acts on the BOARD. Actors live on the BOARD; USERs live on the GAME, which maps each
 * player actor to a user, so a side can change hands (another user, an AI) mid-game.
 * `SYSTEM_ACTOR` is the game itself: setup, follow-ups (`jump`, `manaCollect`), the clock.
 */
export type ActorId = string;
export const SYSTEM_ACTOR: ActorId = "0";
/** The two sides, in turn order. */
export const PLAYER_ACTORS: readonly ActorId[] = ["1", "2"];

export interface Actor {
  id: ActorId;
  mana: number;
  /** Turns this actor has started; its mana cap is `min(startMana + turns - 1, maxMana)`. */
  turns: number;
  /** System actor only: the mana pickup spawner (GAMEDESIGN#hex-types). */
  spawner?: { cooldown: number; drought: number };
}

// --- HEXes ---

/** Like ACTIONS: one table entry per hex type, the rules read it instead of special cases. */
export type HexType = "plain" | "stone" | "crown" | "trampoline";

export interface HexTypeDef {
  /** Pieces can stand on / walk through it. */
  passable: boolean;
  blocksLos: boolean;
  /** A mana pickup may spawn on it. */
  spawnable: boolean;
}

export const HEX_TYPES: Record<HexType, HexTypeDef> = {
  plain: { passable: true, blocksLos: false, spawnable: true },
  stone: { passable: false, blocksLos: true, spawnable: false },
  crown: { passable: true, blocksLos: false, spawnable: false },
  trampoline: { passable: true, blocksLos: false, spawnable: false },
};

export interface Cell {
  hex: Hex;
  type: HexType;
  /** Trampoline only: the landing hex. */
  to?: Hex;
}

// --- PIECEs ---

/** Army pieces plus the mana pickup, which is a piece owned by `SYSTEM_ACTOR`. */
export type BoardPieceType = PieceType | "mana";

export interface BoardPiece {
  id: string;
  type: BoardPieceType;
  owner: ActorId;
  hex: Hex;
  /** Actions taken this turn; the next one costs `base * (exhausted + 1)`. Reset on turn end. */
  exhausted: number;
}

// --- BOARD ---

/**
 *   setup ──gameStart──▶ playing ──gameEnd──▶ ended
 */
export type Phase = "setup" | "playing" | "ended";

export interface Board {
  /** Entries folded in: the BOARD after `log[0..offset)`. */
  offset: number;
  phase: Phase;
  /** Free text about the phase, e.g. "regicide", "resign", "timeout". */
  phaseComment: string | null;
  /** Every hex of the map, written at setup. */
  hexes: Record<HexKey, Cell>;
  pieces: Record<string, BoardPiece>;
  actors: Record<ActorId, Actor>;
  /** The actor on move; null outside `playing`. */
  actorTurn: ActorId | null;
  /** When the current turn ends by itself; null without a clock. */
  turnDeadline: Timestamp | null;
  winner: ActorId | null;
}

export const EMPTY_BOARD: Board = {
  offset: 0,
  phase: "setup",
  phaseComment: null,
  hexes: {},
  pieces: {},
  actors: {},
  actorTurn: null,
  turnDeadline: null,
  winner: null,
};

/**
 * One change to the BOARD. Upserts carry the whole object, so ops are absolute and a client
 * applies them without knowing any rule.
 */
export type BoardOp =
  | { op: "cell"; cell: Cell }
  | { op: "piece"; piece: BoardPiece }
  | { op: "pieceRemove"; id: string }
  | { op: "actor"; actor: Actor }
  | { op: "turn"; actor: ActorId | null; deadline: Timestamp | null }
  | { op: "phase"; phase: Phase; comment: string | null; winner: ActorId | null };

// --- GAME config (engine settings, fixed when the GAME is created) ---

export interface GameConfig {
  startMana: number;
  maxMana: number;
  /** Time per turn; null = no clock. */
  turnMs: number | null;
  /** When the deadline passes: the turn ends, or the actor on move loses. */
  onTimeout: "endTurn" | "forfeit";
}

export const DEFAULT_CONFIG: GameConfig = {
  startMana: 1,
  maxMana: 6,
  turnMs: 24 * 3600 * 1000,
  onTimeout: "forfeit",
};

// --- LOG ---

/** IDs of actions aimed at a hex (piece actions only, not system jumps). */
export type AimedId = "pull" | "melee" | "swap" | "scare" | "strike" | "shoot" | "walk" | "fly";

/** Everything that can be written. The actor taking it is the entry's `by`. */
export type LogAction =
  | { id: AimedId; from: Hex; to: Hex; to2?: Hex }
  /** May be followed by a system `pieceSpawn` of a mana pickup (the server's roll). */
  | { id: "endTurn" }
  | { id: "resign" }
  /** System: the actor on move passed `turnDeadline`. */
  | { id: "timeout"; actor: ActorId }
  /** System: setup (one per hex, then pieces, then `gameStart`); mana pickups. */
  | { id: "cellSpawn"; cell: Cell }
  | { id: "pieceSpawn"; piece: BoardPiece }
  | { id: "gameStart" }
  /** System follow-ups. */
  | { id: "jump"; pieceId: string; from: Hex; to: Hex }
  | { id: "manaCollect"; pieceId: string; actor: ActorId }
  | { id: "gameEnd"; winner: ActorId | null; comment: string };

export interface LogEntry {
  /** 0, 1, 2, ...: the order of the LOG and the SSE event id. */
  offset: number;
  /** When it was written. */
  at: Timestamp;
  by: ActorId;
  action: LogAction;
  /** What it changed; empty if nothing. */
  diff: BoardOp[];
}

/** An action to write, waiting in the queue before it becomes a LogEntry. */
export interface Write {
  by: ActorId;
  action: LogAction;
}
