import type { GameId, GamePage, GameStatus, GameSummary } from "../api/games";
import type { UserId } from "../api/users";
import type { Board, LogEntry } from "../engine/model";
import type {
  GameStore,
  InviteRecord,
  InviteStatus,
  ListGamesOptions,
  StoredGame,
} from "./game.store";

function toSummary(game: StoredGame, viewerId: UserId): GameSummary {
  const { log: _log, ...summary } = game;
  return {
    ...summary,
    inviteCode: game.createdBy.id === viewerId ? game.inviteCode : null,
  };
}

function isParticipant(game: StoredGame, userId: UserId): boolean {
  if (game.createdBy.id === userId) return true;
  return Object.values(game.actors).some((u) => u?.id === userId);
}

function cloneGame(game: StoredGame): StoredGame {
  return { ...game, actors: { ...game.actors }, log: [...game.log] };
}

/**
 * In-memory implementation of `GameStore`.
 * Keeps cached `board` updated alongside `log` on every append, and tracks explicit invites.
 */
export class InMemoryGameStore implements GameStore {
  private readonly games = new Map<string, StoredGame>();
  private readonly invites = new Map<string, InviteRecord>();

  async create(game: StoredGame): Promise<StoredGame> {
    const copy = cloneGame(game);
    this.games.set(copy.id, copy);
    return cloneGame(copy);
  }

  async get(id: GameId): Promise<StoredGame | null> {
    const game = this.games.get(id);
    return game ? cloneGame(game) : null;
  }

  async listByUser(userId: UserId, options: ListGamesOptions): Promise<GamePage> {
    const all = [...this.games.values()]
      .filter((g) => isParticipant(g, userId))
      .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));

    let start = 0;
    if (options.cursor) {
      const idx = all.findIndex((g) => g.id === options.cursor);
      start = idx >= 0 ? idx + 1 : all.length;
    }

    const slice = all.slice(start, start + options.limit);
    const hasMore = start + options.limit < all.length;
    const nextCursor = hasMore && slice.length > 0 ? slice[slice.length - 1].id : null;

    return {
      items: slice.map((g) => toSummary(g, userId)),
      nextCursor,
    };
  }

  async update(
    id: GameId,
    patch: Partial<Pick<StoredGame, "actors" | "inviteCode" | "status">>
  ): Promise<StoredGame | null> {
    const existing = this.games.get(id);
    if (!existing) return null;
    const updated: StoredGame = {
      ...existing,
      ...(patch.actors !== undefined ? { actors: { ...patch.actors } } : {}),
      ...(patch.inviteCode !== undefined ? { inviteCode: patch.inviteCode } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
    };
    this.games.set(id, updated);
    return cloneGame(updated);
  }

  async appendEntries(
    id: GameId,
    entries: LogEntry[],
    board: Board,
    status?: GameStatus
  ): Promise<StoredGame | null> {
    const existing = this.games.get(id);
    if (!existing) return null;
    const updated: StoredGame = {
      ...existing,
      log: [...existing.log, ...entries],
      board,
      ...(status !== undefined ? { status } : {}),
    };
    this.games.set(id, updated);
    return cloneGame(updated);
  }

  async createInvite(invite: InviteRecord): Promise<InviteRecord> {
    const copy: InviteRecord = { ...invite };
    this.invites.set(copy.code, copy);
    return { ...copy };
  }

  async getInvite(code: string): Promise<InviteRecord | null> {
    const invite = this.invites.get(code);
    return invite ? { ...invite } : null;
  }

  async updateInviteStatus(code: string, status: InviteStatus): Promise<InviteRecord | null> {
    const existing = this.invites.get(code);
    if (!existing) return null;
    const updated: InviteRecord = { ...existing, status };
    this.invites.set(code, updated);
    return { ...updated };
  }

  async cancelGameInvites(gameId: GameId): Promise<void> {
    for (const [code, invite] of this.invites) {
      if (invite.gameId === gameId && invite.status === "open") {
        this.invites.set(code, { ...invite, status: "cancelled" });
      }
    }
  }

  async listActiveWithDeadline(): Promise<StoredGame[]> {
    return [...this.games.values()]
      .filter(
        (g) => g.status === "active" && g.board.phase === "playing" && g.board.turnDeadline !== null
      )
      .map(cloneGame);
  }
}
