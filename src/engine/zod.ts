/**
 * Zod schemas for engine types: Board, LogEntry, ClientAction.
 * Aligns with model.ts, hex.ts, pieces.ts types.
 * Used by tests and the HTTP API for validation and serialization.
 */

import { z } from "zod";

// --- Hex ---

export const HexZod = z.object({
  q: z.number().int(),
  r: z.number().int(),
});

// --- Actor ---

export const ActorIdZod = z.string().min(1);

export const ActorZod = z.object({
  id: ActorIdZod,
  mana: z.number().int().nonnegative(),
  turns: z.number().int().nonnegative(),
  spawner: z
    .object({
      cooldown: z.number().int().nonnegative(),
      drought: z.number().int().nonnegative(),
    })
    .optional(),
});

// --- Hex Types ---

export const HexTypeZod = z.enum(["plain", "stone", "crown", "trampoline"]);

export const HexTypeDefZod = z.object({
  passable: z.boolean(),
  blocksLos: z.boolean(),
  spawnable: z.boolean(),
});

export const CellZod = z.object({
  hex: HexZod,
  type: HexTypeZod,
  to: HexZod.optional(),
});

// --- Piece ---

export const PieceTypeZod = z.enum(["king", "witch", "ghost", "assassin", "soldier", "archer"]);

export const BoardPieceTypeZod = z.enum([
  "king",
  "witch",
  "ghost",
  "assassin",
  "soldier",
  "archer",
  "mana",
]);

export const BoardPieceZod = z.object({
  id: z.string().min(1),
  type: BoardPieceTypeZod,
  owner: ActorIdZod,
  hex: HexZod,
  exhausted: z.number().int().nonnegative(),
});

// --- Board ---

export const PhaseZod = z.enum(["setup", "playing", "ended"]);

export const HexKeyZod = z.string();

export const BoardZod = z.object({
  offset: z.number().int().nonnegative(),
  phase: PhaseZod,
  phaseComment: z.string().nullable(),
  hexes: z.record(HexKeyZod, CellZod),
  pieces: z.record(z.string(), BoardPieceZod),
  actors: z.record(ActorIdZod, ActorZod),
  actorTurn: ActorIdZod.nullable(),
  turnDeadline: z.number().int().nonnegative().nullable(),
  winner: ActorIdZod.nullable(),
});

// --- BoardOp ---

export const BoardOpZod = z.union([
  z.object({ op: z.literal("cell"), cell: CellZod }),
  z.object({ op: z.literal("piece"), piece: BoardPieceZod }),
  z.object({ op: z.literal("pieceRemove"), id: z.string() }),
  z.object({ op: z.literal("actor"), actor: ActorZod }),
  z.object({
    op: z.literal("turn"),
    actor: ActorIdZod.nullable(),
    deadline: z.number().int().nonnegative().nullable(),
  }),
  z.object({
    op: z.literal("phase"),
    phase: PhaseZod,
    comment: z.string().nullable(),
    winner: ActorIdZod.nullable(),
  }),
]);

// --- GameConfig ---

export const TimestampZod = z.number().int().nonnegative();

export const GameConfigZod = z.object({
  startMana: z.number().int().min(0).max(10),
  maxMana: z.number().int().min(1).max(20),
  turnMs: z.number().int().nonnegative().nullable(),
  onTimeout: z.enum(["endTurn", "forfeit"]),
});

// --- Log ---

export const AimedIdZod = z.enum([
  "pull",
  "melee",
  "swap",
  "scare",
  "strike",
  "shoot",
  "walk",
  "fly",
]);

export const LogActionZod = z.union([
  z.strictObject({
    id: AimedIdZod,
    from: HexZod,
    to: HexZod,
    to2: HexZod.optional(),
  }),
  z.strictObject({ id: z.literal("endTurn") }),
  z.strictObject({ id: z.literal("resign") }),
  z.strictObject({ id: z.literal("timeout"), actor: ActorIdZod }),
  z.strictObject({ id: z.literal("cellSpawn"), cell: CellZod }),
  z.strictObject({ id: z.literal("pieceSpawn"), piece: BoardPieceZod }),
  z.strictObject({ id: z.literal("gameStart") }),
  z.strictObject({ id: z.literal("jump"), pieceId: z.string(), from: HexZod, to: HexZod }),
  z.strictObject({ id: z.literal("manaCollect"), pieceId: z.string(), actor: ActorIdZod }),
  z.strictObject({
    id: z.literal("gameEnd"),
    winner: ActorIdZod.nullable(),
    comment: z.string(),
  }),
]);

export const LogEntryZod = z.object({
  offset: z.number().int().nonnegative(),
  at: TimestampZod,
  by: ActorIdZod,
  action: LogActionZod,
  diff: z.array(BoardOpZod),
});

export const WriteZod = z.object({
  by: ActorIdZod,
  action: LogActionZod,
});

// --- ClientAction (what the web sends; a subset of LogAction) ---

export const ClientActionZod = z.union([
  z.strictObject({
    id: AimedIdZod,
    from: HexZod,
    to: HexZod,
    to2: HexZod.optional(),
  }),
  z.strictObject({ id: z.literal("endTurn") }),
  z.strictObject({ id: z.literal("resign") }),
]);
export type ClientAction = z.infer<typeof ClientActionZod>;
