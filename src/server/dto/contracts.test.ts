import { describe, expect, it } from "vitest";
import { BoardZod, ClientActionZod, LogEntryZod } from "@engine";
import { Game, GameId, GameStatus, InvitePreview } from "./games";
import { UserId } from "./users";
import {
  DEFAULT_CONFIG,
  EMPTY_BOARD,
  PLAYER_ACTORS,
  createGame,
  endTurn,
  fold,
  getLegalActions,
  resign,
  write,
  act,
} from "@engine";

describe("API contracts", () => {
  it("round-trips real engine Board and LogEntry[] through JSON and Zod schemas", () => {
    let seed = 0.7;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const ctx = { config: { ...DEFAULT_CONFIG, turnMs: 60_000 }, now: 1700000000000, rng };
    const started = createGame(ctx);
    const log = [...started.entries];
    let board = started.board;

    const actor = board.actorTurn!;
    const pieces = Object.values(board.pieces).filter(
      (p) => p.type !== "mana" && p.owner === actor
    );
    const move = pieces
      .flatMap((p) => getLegalActions(board, p.hex, ctx.config))
      .find((a) => a.actionId !== "swap");
    expect(move).toBeDefined();

    const moved = write(
      board,
      { by: actor, action: act(move!.actionId, move!.from, move!.to) },
      { ...ctx, now: ctx.now + 1000 }
    )!;
    board = moved.board;
    log.push(...moved.entries);

    const ended = write(board, { by: actor, action: endTurn() }, { ...ctx, now: ctx.now + 2000 })!;
    board = ended.board;
    log.push(...ended.entries);

    const resigned = write(
      board,
      { by: PLAYER_ACTORS[1], action: resign() },
      { ...ctx, now: ctx.now + 3000 }
    )!;
    board = resigned.board;
    log.push(...resigned.entries);

    const rawBoard = JSON.parse(JSON.stringify(board));
    const parsedBoard = BoardZod.parse(rawBoard);
    expect(parsedBoard).toEqual(board);

    const rawLog = JSON.parse(JSON.stringify(log));
    const parsedLog = rawLog.map((e: unknown) => LogEntryZod.parse(e));
    expect(parsedLog).toEqual(log);
    expect(fold(EMPTY_BOARD, parsedLog)).toEqual(parsedBoard);

    const user1 = { id: UserId.parse("u1"), displayName: "Alice", avatarUrl: null };
    const user2 = { id: UserId.parse("u2"), displayName: "Bob", avatarUrl: null };
    const game = {
      id: GameId.parse("game-1"),
      status: GameStatus.parse("finished"),
      createdBy: user1,
      createdAt: ctx.now,
      config: ctx.config,
      actors: { [PLAYER_ACTORS[0]]: user1, [PLAYER_ACTORS[1]]: user2 },
      inviteCode: null,
      board: parsedBoard,
      log: parsedLog,
    };
    expect(Game.parse(JSON.parse(JSON.stringify(game)))).toEqual(game);

    const invite = {
      gameId: game.id,
      host: user1,
      actor: PLAYER_ACTORS[1],
      config: ctx.config,
      createdAt: ctx.now,
    };
    expect(InvitePreview.parse(JSON.parse(JSON.stringify(invite)))).toEqual(invite);
  });

  it("validates ClientAction strictly", () => {
    expect(
      ClientActionZod.safeParse({ id: "walk", from: { q: 0, r: 3 }, to: { q: 0, r: 2 } }).success
    ).toBe(true);
    expect(ClientActionZod.safeParse({ id: "endTurn" }).success).toBe(true);
    expect(ClientActionZod.safeParse({ id: "resign" }).success).toBe(true);

    // Extra keys rejected
    expect(ClientActionZod.safeParse({ id: "endTurn", extra: true }).success).toBe(false);
    expect(
      ClientActionZod.safeParse({ id: "walk", from: { q: 0, r: 3 }, to: { q: 0, r: 2 }, extra: 1 })
        .success
    ).toBe(false);

    // System actions rejected from clients
    expect(ClientActionZod.safeParse({ id: "gameStart" }).success).toBe(false);
    expect(ClientActionZod.safeParse({ id: "timeout", actor: "1" }).success).toBe(false);
  });
});
