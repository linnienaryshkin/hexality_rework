/**
 * GAME: created by a USER; contains its LOG and the latest BOARD. It maps each player actor
 * of the BOARD to a USER (`actors`), which may change mid-game.
 */
import { z } from "zod";
import { ActorIdZod, BoardZod, GameConfigZod, LogEntryZod, TimestampZod } from "@engine";
import { PublicUser } from "./users";

export const GameId = z.string().min(1);
export type GameId = z.infer<typeof GameId>;

/** Player actor -> the USER controlling it; null while not taken (invite pending). */
export const ActorUsers = z.record(ActorIdZod, PublicUser.nullable());
export type ActorUsers = z.infer<typeof ActorUsers>;

/** High-level lifecycle of the GAME, independent of the engine's `Board.phase`. */
export const GameStatus = z.enum(["waiting", "active", "finished", "cancelled"]);
export type GameStatus = z.infer<typeof GameStatus>;

/** A GAME without its LOG: lists, and the `game` SSE event. */
export const GameSummary = z.object({
  id: GameId,
  status: GameStatus,
  createdBy: PublicUser,
  createdAt: TimestampZod,
  config: GameConfigZod,
  actors: ActorUsers,
  /** Present for the creator until every actor is taken. */
  inviteCode: z.string().nullable(),
  /** The BOARD at the end of the LOG (`board.offset === log.length`): query it directly. */
  board: BoardZod,
});
export type GameSummary = z.infer<typeof GameSummary>;

export const Game = GameSummary.extend({
  log: z.array(LogEntryZod),
});
export type Game = z.infer<typeof Game>;

// --- Requests ---

export const CreateGame = z.strictObject({
  config: GameConfigZod.partial().default({}),
  /** Player seats controlled by the creator (`self`) or left open for an invite. */
  players: z
    .object({ "1": z.enum(["self", "invite"]), "2": z.enum(["self", "invite"]) })
    .refine((players) => players["1"] === "self" || players["2"] === "self", {
      message: "At least one player must be assigned to self",
    })
    .optional(),
});
export type CreateGame = z.input<typeof CreateGame>;

export const ListGamesQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListGamesQuery = z.input<typeof ListGamesQuery>;

export const GamePage = z.object({
  items: z.array(GameSummary),
  nextCursor: z.string().nullable(),
});
export type GamePage = z.infer<typeof GamePage>;

export const InviteCode = z.string().regex(/^[A-Z0-9]{6}$/);

/** What an invite link shows before accepting it. */
export const InvitePreview = z.object({
  gameId: GameId,
  host: PublicUser,
  /** The specific actor seat the accepting user will join as. */
  actor: ActorIdZod,
  config: GameConfigZod,
  createdAt: TimestampZod,
});
export type InvitePreview = z.infer<typeof InvitePreview>;
