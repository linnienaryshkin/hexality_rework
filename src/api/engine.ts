/**
 * Zod schemas for the BOARD and LOG (src/engine/model.ts). They mirror the engine types
 * (checked at the bottom): the server validates input with them, the client trusts the LOG.
 */
import { z } from "zod";
import type * as M from "../engine/model";

export const Timestamp = z.number().int().nonnegative();
export type Timestamp = z.infer<typeof Timestamp>;

export const Hex = z.object({ q: z.int(), r: z.int() });
export type Hex = z.infer<typeof Hex>;

export const HexKey = z.string().regex(/^-?\d+,-?\d+$/);

/** `"0"` is the system (the game itself); players are `"1"`, `"2"`. */
export const ActorId = z.string().min(1);
export type ActorId = z.infer<typeof ActorId>;

export const Actor = z.object({
  id: ActorId,
  mana: z.int().nonnegative(),
  turns: z.int().nonnegative(),
  spawner: z.object({ cooldown: z.int().nonnegative(), drought: z.int().nonnegative() }).optional(),
});
export type Actor = z.infer<typeof Actor>;

export const HexType = z.enum(["plain", "stone", "crown", "trampoline"]);
export type HexType = z.infer<typeof HexType>;

export const Cell = z.object({ hex: Hex, type: HexType, to: Hex.optional() });
export type Cell = z.infer<typeof Cell>;

export const BoardPieceType = z.enum([
  "king",
  "witch",
  "ghost",
  "assassin",
  "soldier",
  "archer",
  "mana",
]);
export type BoardPieceType = z.infer<typeof BoardPieceType>;

export const BoardPiece = z.object({
  id: z.string().min(1),
  type: BoardPieceType,
  owner: ActorId,
  hex: Hex,
  exhausted: z.int().nonnegative(),
});
export type BoardPiece = z.infer<typeof BoardPiece>;

export const Phase = z.enum(["setup", "playing", "ended"]);
export type Phase = z.infer<typeof Phase>;

export const Board = z.object({
  offset: z.int().nonnegative(),
  phase: Phase,
  phaseComment: z.string().nullable(),
  hexes: z.record(HexKey, Cell),
  pieces: z.record(z.string(), BoardPiece),
  actors: z.record(ActorId, Actor),
  actorTurn: ActorId.nullable(),
  turnDeadline: Timestamp.nullable(),
  winner: ActorId.nullable(),
});
export type Board = z.infer<typeof Board>;

export const BoardOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("cell"), cell: Cell }),
  z.object({ op: z.literal("piece"), piece: BoardPiece }),
  z.object({ op: z.literal("pieceRemove"), id: z.string() }),
  z.object({ op: z.literal("actor"), actor: Actor }),
  z.object({ op: z.literal("turn"), actor: ActorId.nullable(), deadline: Timestamp.nullable() }),
  z.object({
    op: z.literal("phase"),
    phase: Phase,
    comment: z.string().nullable(),
    winner: ActorId.nullable(),
  }),
]);
export type BoardOp = z.infer<typeof BoardOp>;

export const GameConfig = z.object({
  startMana: z.int().min(0),
  maxMana: z.int().min(1),
  turnMs: z
    .int()
    .min(10 * 1000)
    .max(7 * 24 * 3600 * 1000)
    .nullable(),
  onTimeout: z.enum(["endTurn", "forfeit"]),
});
export type GameConfig = z.infer<typeof GameConfig>;

/** Ids of the actions an actor aims at a hex with a piece. */
export const AimedId = z.enum(["pull", "melee", "swap", "scare", "strike", "shoot", "walk", "fly"]);

const Aimed = z.object({ id: AimedId, from: Hex, to: Hex, to2: Hex.optional() });

/** What a client may cast; the actor is the caller's seat. */
export const ClientAction = z.discriminatedUnion("id", [
  Aimed.strict(),
  z.strictObject({ id: z.literal("endTurn") }),
  z.strictObject({ id: z.literal("resign") }),
]);
export type ClientAction = z.infer<typeof ClientAction>;

export const LogAction = z.discriminatedUnion("id", [
  Aimed,
  z.object({ id: z.literal("endTurn") }),
  z.object({ id: z.literal("resign") }),
  z.object({ id: z.literal("timeout"), actor: ActorId }),
  z.object({ id: z.literal("cellSpawn"), cell: Cell }),
  z.object({ id: z.literal("pieceSpawn"), piece: BoardPiece }),
  z.object({ id: z.literal("gameStart") }),
  z.object({ id: z.literal("jump"), pieceId: z.string(), from: Hex, to: Hex }),
  z.object({ id: z.literal("manaCollect"), pieceId: z.string(), actor: ActorId }),
  z.object({ id: z.literal("gameEnd"), winner: ActorId.nullable(), comment: z.string() }),
]);
export type LogAction = z.infer<typeof LogAction>;

export const LogEntry = z.object({
  offset: z.int().nonnegative(),
  at: Timestamp,
  by: ActorId,
  action: LogAction,
  diff: z.array(BoardOp),
});
export type LogEntry = z.infer<typeof LogEntry>;

// --- Compile-time checks: each schema accepts exactly the engine type ---

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
export type _EngineSchemaChecks = [
  Assert<Same<Hex, import("../engine/hex").Hex>>,
  Assert<Same<Actor, M.Actor>>,
  Assert<Same<HexType, M.HexType>>,
  Assert<Same<Cell, M.Cell>>,
  Assert<Same<BoardPieceType, M.BoardPieceType>>,
  Assert<Same<BoardPiece, M.BoardPiece>>,
  Assert<Same<Phase, M.Phase>>,
  Assert<Same<Board, M.Board>>,
  Assert<Same<BoardOp, M.BoardOp>>,
  Assert<Same<GameConfig, M.GameConfig>>,
  Assert<Same<LogAction, M.LogAction>>,
  Assert<Same<LogEntry, M.LogEntry>>,
];
