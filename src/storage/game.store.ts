import type { Game, GameId, GamePage, GameStatus } from "../api/games";
import type { UserId } from "../api/users";
import type { ActorId, Board, LogEntry } from "../engine/model";

export const GAME_STORE = Symbol("GAME_STORE");

export type StoredGame = Game;

export type InviteStatus = "open" | "accepted" | "cancelled";

export interface InviteRecord {
  code: string;
  gameId: GameId;
  actor: ActorId;
  status: InviteStatus;
}

export interface ListGamesOptions {
  cursor?: string;
  limit: number;
}

export interface GameStore {
  create(game: StoredGame): Promise<StoredGame>;
  get(id: GameId): Promise<StoredGame | null>;
  listByUser(userId: UserId, options: ListGamesOptions): Promise<GamePage>;
  update(
    id: GameId,
    patch: Partial<Pick<StoredGame, "actors" | "inviteCode" | "status">>
  ): Promise<StoredGame | null>;
  appendEntries(
    id: GameId,
    entries: LogEntry[],
    board: Board,
    status?: GameStatus
  ): Promise<StoredGame | null>;
  createInvite(invite: InviteRecord): Promise<InviteRecord>;
  getInvite(code: string): Promise<InviteRecord | null>;
  updateInviteStatus(code: string, status: InviteStatus): Promise<InviteRecord | null>;
  cancelGameInvites(gameId: GameId): Promise<void>;
  listActiveWithDeadline(): Promise<StoredGame[]>;
}
