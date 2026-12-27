/**
 * Engine public API: pure gameplay types and functions.
 * No HTTP, NestJS, or storage concerns.
 * Usable by web, AI, server, and tests.
 */

export type {
  ActorId,
  Actor,
  Timestamp,
  HexKey,
  HexType,
  HexTypeDef,
  Cell,
  BoardPieceType,
  BoardPiece,
  Phase,
  Board,
  BoardOp,
  GameConfig,
  AimedId,
  LogAction,
  LogEntry,
  Write,
} from "./model";
export { GAME_ACTOR, PLAYER_ACTORS, HEX_TYPES, EMPTY_BOARD, DEFAULT_CONFIG } from "./model";

export type { Hex } from "./hex";
export { key, neighbors, distance } from "./hex";

export type { PieceType } from "./pieces";
export { PIECE_DEFS } from "./pieces";

export { createGame, setup, getLegalActions, hasAnyLegalAction } from "./game";
export type { LegalAction } from "./game";

export { write, writeAll } from "./engine";
export type { WriteResult } from "./engine";

export { fold } from "./fold";

export {
  act,
  endTurn,
  resign,
  timeout,
  cellSpawn,
  pieceSpawn,
  gameStart,
  jump,
  manaCollect,
  gameEnd,
  asWrite,
} from "./log";

export { bfsReachable, hasLineOfSight, targetsOf } from "./actions";

// --- Zod schemas (validators for parsing and serialization) ---
export {
  HexZod,
  ActorIdZod,
  ActorZod,
  HexTypeZod,
  HexTypeDefZod,
  CellZod,
  PieceTypeZod,
  BoardPieceTypeZod,
  BoardPieceZod,
  PhaseZod,
  HexKeyZod,
  BoardZod,
  BoardOpZod,
  TimestampZod,
  GameConfigZod,
  AimedIdZod,
  LogActionZod,
  LogEntryZod,
  WriteZod,
  ClientActionZod,
  type ClientAction,
} from "./zod";
