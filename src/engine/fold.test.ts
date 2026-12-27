import { describe, it, expect } from "vitest";
import {
  DEFAULT_CONFIG,
  EMPTY_BOARD,
  PLAYER_ACTORS,
  GAME_ACTOR,
  applyEntry,
  applyOp,
  createGame,
  diffBoards,
  endTurn,
  fold,
  getLegalActions,
  resign,
  standardMap,
  write,
  act,
} from "./game";
import { hex, key } from "./hex";
import { blocksLos, cellAt, isPassable, isSpawnable, landingOf, manaAt, pieceAt } from "./hexes";
import type { Board, BoardPiece, Cell } from "./model";

describe("hexes helpers", () => {
  const mapCells = standardMap();
  const board: Board = {
    ...EMPTY_BOARD,
    hexes: Object.fromEntries(mapCells.map((c) => [key(c.hex), c])),
  };

  it("classifies standard map cells", () => {
    expect(cellAt(board, hex(0, 0))?.type).toBe("crown");
    expect(isPassable(board, hex(0, 0))).toBe(true);
    expect(blocksLos(board, hex(0, 0))).toBe(false);
    expect(isSpawnable(board, hex(0, 0))).toBe(false);

    expect(cellAt(board, hex(-2, 0))?.type).toBe("stone");
    expect(isPassable(board, hex(-2, 0))).toBe(false);
    expect(blocksLos(board, hex(-2, 0))).toBe(true);
    expect(isSpawnable(board, hex(-2, 0))).toBe(false);

    expect(cellAt(board, hex(-3, 1))?.type).toBe("trampoline");
    expect(landingOf(board, hex(-3, 1))).toEqual(hex(0, 1));
    expect(isPassable(board, hex(-3, 1))).toBe(true);
    expect(isSpawnable(board, hex(-3, 1))).toBe(false);

    expect(cellAt(board, hex(1, 0))?.type).toBe("plain");
    expect(isPassable(board, hex(1, 0))).toBe(true);
    expect(blocksLos(board, hex(1, 0))).toBe(false);
    expect(isSpawnable(board, hex(1, 0))).toBe(true);

    expect(cellAt(board, hex(99, 99))).toBeUndefined();
    expect(isPassable(board, hex(99, 99))).toBe(false);
    expect(blocksLos(board, hex(99, 99))).toBe(true);
    expect(isSpawnable(board, hex(99, 99))).toBe(false);
    expect(landingOf(board, hex(1, 0))).toBeNull();
  });

  it("distinguishes army pieces from mana pickups on the same hex", () => {
    const soldier: BoardPiece = {
      id: "1-soldier-0",
      type: "soldier",
      owner: PLAYER_ACTORS[0],
      hex: hex(1, 0),
      exhausted: 0,
    };
    const mana: BoardPiece = {
      id: "mana-1",
      type: "mana",
      owner: GAME_ACTOR,
      hex: hex(1, 0),
      exhausted: 0,
    };
    const withBoth: Board = {
      ...board,
      pieces: { [soldier.id]: soldier, [mana.id]: mana },
    };
    expect(pieceAt(withBoth, hex(1, 0))).toEqual(soldier);
    expect(manaAt(withBoth, hex(1, 0))).toEqual(mana);
  });
});

describe("fold and diffBoards", () => {
  it("fold defaults to EMPTY_BOARD with empty entries", () => {
    expect(fold()).toEqual(EMPTY_BOARD);
    expect(fold(EMPTY_BOARD, [])).toEqual(EMPTY_BOARD);
  });

  it("applyOp applies each op type immutably", () => {
    const cell: Cell = { hex: hex(0, 0), type: "crown" };
    const piece: BoardPiece = {
      id: "p1",
      type: "king",
      owner: "1",
      hex: hex(0, 0),
      exhausted: 0,
    };
    let b = applyOp(EMPTY_BOARD, { op: "cell", cell });
    expect(b.hexes["0,0"]).toEqual(cell);
    expect(EMPTY_BOARD.hexes).toEqual({});

    b = applyOp(b, { op: "piece", piece });
    expect(b.pieces["p1"]).toEqual(piece);

    b = applyOp(b, { op: "actor", actor: { id: "1", mana: 2, turns: 1 } });
    expect(b.actors["1"]).toEqual({ id: "1", mana: 2, turns: 1 });

    b = applyOp(b, { op: "turn", actor: "1", deadline: 1234 });
    expect(b.actorTurn).toBe("1");
    expect(b.turnDeadline).toBe(1234);

    b = applyOp(b, { op: "phase", phase: "playing", comment: null, winner: null });
    expect(b.phase).toBe("playing");

    b = applyOp(b, { op: "pieceRemove", id: "p1" });
    expect(b.pieces["p1"]).toBeUndefined();

    const ops = diffBoards(EMPTY_BOARD, b);
    let rebuilt = EMPTY_BOARD;
    for (const op of ops) rebuilt = applyOp(rebuilt, op);
    expect(rebuilt).toEqual(b);
  });

  it("fold(EMPTY_BOARD, entries) equals board at every offset 0..entries.length", () => {
    let seed = 0.123;
    const rng = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const ctx = { config: { ...DEFAULT_CONFIG, turnMs: 60_000 }, now: 1000, rng };
    const started = createGame(ctx);
    const entries = [...started.entries];
    let board = started.board;

    // Verify setup entries fold consistently
    let incremental = EMPTY_BOARD;
    for (let i = 0; i < entries.length; i++) {
      expect(fold(EMPTY_BOARD, entries.slice(0, i))).toEqual(incremental);
      incremental = applyEntry(incremental, entries[i]);
    }
    expect(incremental).toEqual(board);

    // Play several turns with real legal actions
    for (let step = 0; step < 8 && board.phase === "playing"; step++) {
      const actor = board.actorTurn!;
      const pieces = Object.values(board.pieces).filter(
        (p) => p.type !== "mana" && p.owner === actor
      );
      let moved = false;
      for (const p of pieces) {
        const legal = getLegalActions(board, p.hex, ctx.config);
        if (legal.length > 0 && legal[0].actionId !== "swap") {
          const res = write(
            board,
            { by: actor, action: act(legal[0].actionId, legal[0].from, legal[0].to) },
            { ...ctx, now: ctx.now + (step + 1) * 100 }
          );
          if (res) {
            board = res.board;
            entries.push(...res.entries);
            moved = true;
            break;
          }
        }
      }
      if (!moved) {
        const res = write(board, { by: actor, action: endTurn() }, ctx);
        expect(res).not.toBeNull();
        board = res!.board;
        entries.push(...res!.entries);
      }
    }

    // End the game with resign
    if (board.phase === "playing") {
      const res = write(board, { by: board.actorTurn!, action: resign() }, ctx);
      expect(res).not.toBeNull();
      board = res!.board;
      entries.push(...res!.entries);
    }

    expect(board.phase).toBe("ended");
    expect(fold(EMPTY_BOARD, entries)).toEqual(board);
    expect(board.offset).toBe(entries.length);

    // Verify every prefix matches consecutive applyEntry steps
    let cursor = EMPTY_BOARD;
    for (let i = 0; i <= entries.length; i++) {
      expect(fold(EMPTY_BOARD, entries.slice(0, i))).toEqual(cursor);
      if (i < entries.length) cursor = applyEntry(cursor, entries[i]);
    }
  });
});
