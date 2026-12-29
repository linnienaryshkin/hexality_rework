import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import {
  GameId,
  type CreateGame,
  type Game,
  type GamePage,
  type GameStatus,
  type GameSummary,
  type InvitePreview,
  type PublicUser,
  type UserId,
} from "@api";
import {
  DEFAULT_CONFIG,
  EMPTY_BOARD,
  GAME_ACTOR,
  PLAYER_ACTORS,
  setup,
  write,
  writeAll,
  type ActorId,
  type Board,
  type ClientAction,
} from "@engine";
import { GAME_STORE, type GameStore, type StoredGame } from "../storage/game.store";
import { ApiException } from "../common/api-error";
import { ClockService } from "./clock.service";
import { EventsService, type InviteAcceptedEvent } from "./events.service";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_LENGTH = 6;

function generateGameId(): GameId {
  return GameId.parse(randomBytes(9).toString("base64url"));
}

function generateInviteCode(): string {
  const bytes = randomBytes(INVITE_LENGTH);
  let code = "";
  for (let i = 0; i < INVITE_LENGTH; i++) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

function toSummary(game: StoredGame, viewerId?: UserId): GameSummary {
  const { log: _log, ...summary } = game;
  return {
    ...summary,
    inviteCode: viewerId === undefined || game.createdBy.id === viewerId ? game.inviteCode : null,
  };
}

function isParticipant(game: StoredGame, userId: UserId): boolean {
  if (game.createdBy.id === userId) return true;
  return Object.values(game.actors).some((u) => u?.id === userId);
}

@Injectable()
export class GamesService implements OnModuleInit, OnModuleDestroy {
  private readonly locks = new Map<string, Promise<unknown>>();
  private unsubscribeInviteAccepted: (() => void) | null = null;

  constructor(
    @Inject(GAME_STORE) private readonly gameStore: GameStore,
    @Inject(ClockService) private readonly clock: ClockService,
    @Inject(EventsService) private readonly events: EventsService
  ) {}

  async onModuleInit(): Promise<void> {
    this.clock.setHandler((gameId, deadline) => this.handleTimeout(gameId, deadline));
    this.unsubscribeInviteAccepted = this.events.onInviteAccepted((event) =>
      this.handleInviteAccepted(event)
    );
    const active = await this.gameStore.listActiveWithDeadline();
    for (const game of active) {
      this.clock.schedule(game.id, game.board.turnDeadline);
    }
  }

  onModuleDestroy(): void {
    this.unsubscribeInviteAccepted?.();
    this.unsubscribeInviteAccepted = null;
  }

  private withLock<T>(gameId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(gameId) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.locks.set(gameId, next);
    next.finally(() => {
      if (this.locks.get(gameId) === next) {
        this.locks.delete(gameId);
      }
    });
    return next;
  }

  private async uniqueInviteCode(): Promise<string> {
    for (let i = 0; i < 16; i++) {
      const code = generateInviteCode();
      if ((await this.gameStore.getInvite(code)) === null) return code;
    }
    throw new Error("Failed to generate unique invite code");
  }

  async createGame(creator: PublicUser, input: CreateGame): Promise<GameSummary> {
    const config = { ...DEFAULT_CONFIG, ...input.config };
    const defaultAssigned = PLAYER_ACTORS[Math.floor(Math.random() * PLAYER_ACTORS.length)];
    const players: Record<ActorId, "self" | "invite"> = input.players
      ? input.players
      : Object.fromEntries(
          PLAYER_ACTORS.map((id) => [id, id === defaultAssigned ? "self" : "invite"])
        );
    const actors: Record<ActorId, PublicUser | null> = {};
    for (const id of PLAYER_ACTORS) {
      actors[id] = players[id] === "self" ? creator : null;
    }

    const invitedActor = PLAYER_ACTORS.find((id) => players[id] === "invite") ?? null;
    const inviteCode = invitedActor ? await this.uniqueInviteCode() : null;
    const game: StoredGame = {
      id: generateGameId(),
      status: "waiting",
      createdBy: creator,
      createdAt: Date.now(),
      config,
      actors,
      inviteCode,
      board: EMPTY_BOARD,
      log: [],
    };

    let stored = await this.gameStore.create(game);
    if (inviteCode && invitedActor) {
      await this.gameStore.createInvite({
        code: inviteCode,
        gameId: stored.id,
        actor: invitedActor,
        status: "open",
      });
    } else {
      const ctx = { config, now: Date.now(), rng: Math.random };
      const result = writeAll(EMPTY_BOARD, setup(ctx), ctx);
      stored = (await this.gameStore.appendEntries(
        stored.id,
        result.entries,
        result.board,
        "active"
      ))!;
      this.clock.schedule(stored.id, result.board.turnDeadline);
    }
    return toSummary(stored, creator.id);
  }

  async listGames(user: PublicUser, query: { cursor?: string; limit: number }): Promise<GamePage> {
    return this.gameStore.listByUser(user.id, query);
  }

  async getGame(user: PublicUser, gameId: GameId): Promise<GameSummary> {
    const game = await this.gameStore.get(gameId);
    if (!game) {
      throw new ApiException("not_found", "Game not found");
    }
    if (!isParticipant(game, user.id)) {
      throw new ApiException("forbidden", "Not a participant of this game");
    }
    return toSummary(game, user.id);
  }

  async getFullGame(user: PublicUser, gameId: GameId): Promise<Game> {
    const game = await this.gameStore.get(gameId);
    if (!game) {
      throw new ApiException("not_found", "Game not found");
    }
    if (!isParticipant(game, user.id)) {
      throw new ApiException("forbidden", "Not a participant of this game");
    }
    return {
      ...game,
      inviteCode: game.createdBy.id === user.id ? game.inviteCode : null,
    };
  }

  /** Soft delete: marks a waiting game as `cancelled` and invalidates its open invites. */
  async deleteGame(user: PublicUser, gameId: GameId): Promise<void> {
    await this.withLock(gameId, async () => {
      const game = await this.gameStore.get(gameId);
      if (!game) {
        throw new ApiException("not_found", "Game not found");
      }
      if (game.createdBy.id !== user.id) {
        throw new ApiException("forbidden", "Only the creator may delete this game");
      }
      if (game.status !== "waiting") {
        throw new ApiException("wrong_phase", "Cannot cancel a game after it has started");
      }
      this.clock.cancel(gameId);
      await this.gameStore.cancelGameInvites(gameId);
      const updated = await this.gameStore.update(gameId, {
        status: "cancelled",
        inviteCode: null,
      });
      if (updated) {
        this.events.emit(gameId, { type: "game", data: toSummary(updated) });
      }
    });
  }

  async getInvite(code: string): Promise<InvitePreview> {
    const invite = await this.gameStore.getInvite(code);
    if (!invite || invite.status !== "open") {
      throw new ApiException("not_found", "Invite not found");
    }
    const game = await this.gameStore.get(invite.gameId);
    if (!game || game.status !== "waiting") {
      throw new ApiException("not_found", "Invite not found");
    }
    return {
      gameId: game.id,
      host: game.createdBy,
      actor: invite.actor,
      config: game.config,
      createdAt: game.createdAt,
    };
  }

  /**
   * Accepts an invite for its specific actor seat and emits `inviteAccepted`.
   * Starting the game (`setup` + `appendEntries`) is handled by `handleInviteAccepted`.
   */
  async acceptInvite(user: PublicUser, code: string): Promise<GameSummary> {
    const initial = await this.gameStore.getInvite(code);
    if (!initial) {
      throw new ApiException("not_found", "Invite not found");
    }
    if (initial.status !== "open") {
      throw new ApiException("invite_unavailable", "Invite is no longer available");
    }

    const acceptedEvent = await this.withLock(initial.gameId, async () => {
      const invite = await this.gameStore.getInvite(code);
      if (!invite || invite.status !== "open") {
        throw new ApiException("invite_unavailable", "Invite is no longer available");
      }

      const game = await this.gameStore.get(invite.gameId);
      if (!game || game.status !== "waiting") {
        throw new ApiException("invite_unavailable", "Game is no longer accepting players");
      }

      if (game.actors[invite.actor] !== null) {
        throw new ApiException("invite_unavailable", "Invite actor seat is already taken");
      }

      const actors = { ...game.actors, [invite.actor]: user };
      await this.gameStore.updateInviteStatus(code, "accepted");
      const updated = await this.gameStore.update(game.id, { actors, inviteCode: null });
      if (!updated) {
        throw new ApiException("not_found", "Game not found");
      }

      this.events.emit(game.id, { type: "game", data: toSummary(updated) });

      const event: InviteAcceptedEvent = {
        gameId: game.id,
        actor: invite.actor,
        user,
        code,
      };
      return event;
    });

    await this.events.emitInviteAccepted(acceptedEvent);

    const latest = await this.gameStore.get(acceptedEvent.gameId);
    if (!latest) {
      throw new ApiException("not_found", "Game not found");
    }
    return toSummary(latest, user.id);
  }

  /** Event handler for `inviteAccepted`: starts the game if every actor seat is now filled. */
  async handleInviteAccepted(event: InviteAcceptedEvent): Promise<void> {
    await this.withLock(event.gameId, async () => {
      const game = await this.gameStore.get(event.gameId);
      if (
        !game ||
        game.status !== "waiting" ||
        game.board.phase !== "setup" ||
        game.log.length > 0
      ) {
        return;
      }

      const allFilled = PLAYER_ACTORS.every((id) => game.actors[id] !== null);
      if (!allFilled) {
        return;
      }

      const ctx = { config: game.config, now: Date.now(), rng: Math.random };
      const result = writeAll(EMPTY_BOARD, setup(ctx), ctx);
      const updated = await this.gameStore.appendEntries(
        game.id,
        result.entries,
        result.board,
        "active"
      );
      if (!updated) return;

      this.clock.schedule(game.id, result.board.turnDeadline);
      this.events.emit(game.id, { type: "game", data: toSummary(updated) });
      for (const entry of result.entries) {
        this.events.emit(game.id, { type: "entry", data: entry });
      }
    });
  }

  async castAction(
    user: PublicUser,
    gameId: GameId,
    ifMatch: number,
    action: ClientAction
  ): Promise<number> {
    return this.withLock(gameId, async () => {
      const game = await this.gameStore.get(gameId);
      if (!game) {
        throw new ApiException("not_found", "Game not found");
      }

      const ownedActors = PLAYER_ACTORS.filter((id) => game.actors[id]?.id === user.id);
      if (ownedActors.length === 0) {
        throw new ApiException("forbidden", "Not a player of this game");
      }

      if (ifMatch !== game.board.offset) {
        throw new ApiException(
          "stale_log",
          `Expected log offset ${game.board.offset}, got ${ifMatch}`
        );
      }

      if (game.status !== "active" || game.board.phase !== "playing") {
        throw new ApiException(
          "wrong_phase",
          `Game is ${game.status} (board phase ${game.board.phase})`
        );
      }

      const actorId =
        game.board.actorTurn && ownedActors.includes(game.board.actorTurn)
          ? game.board.actorTurn
          : ownedActors[0];

      const ctx = { config: game.config, now: Date.now(), rng: Math.random };
      const result = write(game.board, { by: actorId, action }, ctx);
      if (!result) {
        throw new ApiException("illegal_action", "Action is not legal");
      }

      await this.commitResult(gameId, result.entries, result.board);
      return result.board.offset;
    });
  }

  async handleTimeout(gameId: GameId, expectedDeadline: number): Promise<void> {
    await this.withLock(gameId, async () => {
      const game = await this.gameStore.get(gameId);
      if (
        !game ||
        game.status !== "active" ||
        game.board.phase !== "playing" ||
        !game.board.actorTurn ||
        game.board.turnDeadline !== expectedDeadline
      ) {
        return;
      }

      const ctx = { config: game.config, now: Date.now(), rng: Math.random };
      const result = write(
        game.board,
        { by: GAME_ACTOR, action: { id: "timeout", actor: game.board.actorTurn } },
        ctx
      );
      if (!result) return;

      await this.commitResult(gameId, result.entries, result.board);
    });
  }

  private async commitResult(
    gameId: GameId,
    entries: StoredGame["log"],
    board: Board
  ): Promise<void> {
    const nextStatus: GameStatus = board.phase === "ended" ? "finished" : "active";
    const updated = await this.gameStore.appendEntries(gameId, entries, board, nextStatus);
    this.clock.schedule(gameId, board.turnDeadline);
    for (const entry of entries) {
      this.events.emit(gameId, { type: "entry", data: entry });
    }
    if (nextStatus === "finished" && updated) {
      this.events.emit(gameId, { type: "game", data: toSummary(updated) });
    }
  }
}
