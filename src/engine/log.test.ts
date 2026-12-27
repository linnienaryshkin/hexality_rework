import { describe, it, expect } from "vitest";
import { hex, key } from "./hex";
import type { Hex } from "./hex";
import {
  DEFAULT_CONFIG,
  EMPTY_BOARD,
  PLAYER_ACTORS,
  GAME_ACTOR,
  act as actionOf,
  createGame,
  endTurn,
  fold,
  getLegalActions,
  jump,
  manaAt,
  manaCollect,
  pieceAt,
  pieceSpawn,
  resign,
  setup,
  standardMap,
  timeout,
  write,
  writeAll,
} from "./game";
import type { ActorId, AimedId, Board, BoardPiece, Cell, GameConfig, LogEntry } from "./model";
import type { PieceType } from "./pieces";
import { MAX_QUEUE_ACTIONS } from "./rules";
import { hasLineOfSight } from "./actions";

const P1 = PLAYER_ACTORS[0];
const P2 = PLAYER_ACTORS[1];

function piece(type: PieceType, owner: ActorId, id: string, q: number, r: number): BoardPiece {
  return { id, type, owner, hex: hex(q, r), exhausted: 0 };
}

function buildConfig(overrides: Partial<GameConfig> = {}): GameConfig {
  return {
    ...DEFAULT_CONFIG,
    startMana: 6,
    maxMana: 6,
    turnMs: null,
    onTimeout: "forfeit",
    ...overrides,
  };
}

function boardWith(
  pieces: BoardPiece[],
  opts: {
    stones?: Hex[];
    mana?: number;
    maxMana?: number;
    pickup?: Hex;
    cooldown?: number;
    map?: Cell[];
    onTimeout?: GameConfig["onTimeout"];
    turnMs?: number | null;
  } = {}
): { board: Board; config: GameConfig; log: LogEntry[] } {
  const stoneKeys = new Set((opts.stones ?? []).map(key));
  const cells = opts.map
    ? opts.map
    : standardMap().map((c) => {
        if (c.type === "stone") return { hex: c.hex, type: "plain" as const };
        return stoneKeys.has(key(c.hex)) ? { hex: c.hex, type: "stone" as const } : c;
      });
  if (opts.stones) {
    for (const s of opts.stones) {
      if (!cells.some((c) => key(c.hex) === key(s))) {
        cells.push({ hex: s, type: "stone" });
      }
    }
  }

  const hexes: Record<string, Cell> = {};
  for (const c of cells) hexes[key(c.hex)] = c;

  const m = opts.mana ?? 6;
  const maxMana = opts.maxMana ?? m;
  const config = buildConfig({
    startMana: maxMana,
    maxMana,
    turnMs: opts.turnMs ?? null,
    onTimeout: opts.onTimeout ?? "forfeit",
  });

  const startBoard: Board = {
    ...EMPTY_BOARD,
    phase: "playing",
    hexes,
    pieces: {},
    actors: {
      [GAME_ACTOR]: {
        id: GAME_ACTOR,
        mana: 0,
        turns: 0,
        spawner: { cooldown: opts.cooldown ?? 3, drought: 0 },
      },
      [P1]: { id: P1, mana: m, turns: 1 },
      [P2]: { id: P2, mana: m, turns: 1 },
    },
    actorTurn: P1,
  };

  const writes = pieces.map((p) => ({ by: GAME_ACTOR, action: pieceSpawn(p) }));
  if (opts.pickup) {
    writes.push({
      by: GAME_ACTOR,
      action: pieceSpawn({
        id: "mana-init",
        type: "mana",
        owner: GAME_ACTOR,
        hex: opts.pickup,
        exhausted: 0,
      }),
    });
  }

  const ctx = { config, now: 1000, rng: () => 0.99 };
  const res = writeAll(startBoard, writes, ctx);
  expect(fold(startBoard, res.entries)).toEqual(res.board);
  return { board: res.board, config, log: res.entries };
}

const K1 = () => piece("king", P1, "1-king-0", -4, 4);
const K2 = () => piece("king", P2, "2-king-0", 4, -4);

function doAct(
  board: Board,
  config: GameConfig,
  from: [number, number],
  to: [number, number],
  id: AimedId,
  to2?: [number, number],
  rng: () => number = () => 0.99
) {
  const by = board.actorTurn ?? P1;
  const res = write(
    board,
    { by, action: actionOf(id, hex(...from), hex(...to), to2 ? hex(...to2) : undefined) },
    { config, now: 2000, rng }
  );
  expect(res).not.toBeNull();
  expect(fold(board, res!.entries)).toEqual(res!.board);
  return res!;
}

const at = (b: Board, q: number, r: number) => pieceAt(b, hex(q, r));
const types = (entries: LogEntry[]) => entries.map((e) => e.action.id);

describe("ghost scare", () => {
  it("makes an enemy flee one hex directly away into an empty hex", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e", 0, 2),
    ]);
    const res = doAct(board, config, [0, 3], [0, 2], "scare");
    expect(at(res.board, 0, 1)?.id).toBe("e");
    expect(at(res.board, 0, 2)).toBeUndefined();
    expect(at(res.board, 0, 3)?.id).toBe("g");
  });

  it("works at distance 2 with the ghost staying put", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e", 0, 1),
    ]);
    const res = doAct(board, config, [0, 3], [0, 1], "scare");
    expect(at(res.board, 0, 0)?.id).toBe("e");
    expect(at(res.board, 0, 3)?.id).toBe("g");
  });

  it("only targets straight lines", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e", 1, 1),
    ]);
    expect(
      getLegalActions(board, hex(0, 3), config).filter((a) => a.actionId === "scare")
    ).toHaveLength(0);
  });

  it("does not target allies", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P1, "a", 0, 2),
    ]);
    expect(
      getLegalActions(board, hex(0, 3), config).filter((a) => a.actionId === "scare")
    ).toHaveLength(0);
  });

  it("crushes the target against a stone; the stone survives", () => {
    const { board, config } = boardWith(
      [K1(), K2(), piece("ghost", P1, "g", 0, 3), piece("soldier", P2, "e", 0, 2)],
      { stones: [hex(0, 1)] }
    );
    const res = doAct(board, config, [0, 3], [0, 2], "scare");
    expect(at(res.board, 0, 2)).toBeUndefined();
    expect(res.board.hexes[key(hex(0, 1))]?.type).toBe("stone");
  });

  it("crushes the target against the board edge", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 2),
      piece("soldier", P2, "e", 0, 4),
    ]);
    const res = doAct(board, config, [0, 2], [0, 4], "scare");
    expect(at(res.board, 0, 4)).toBeUndefined();
  });

  it("kills both target and blocker when it flees into another piece", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e1", 0, 2),
      piece("archer", P2, "e2", 0, 1),
    ]);
    const res = doAct(board, config, [0, 3], [0, 2], "scare");
    expect(at(res.board, 0, 2)).toBeUndefined();
    expect(at(res.board, 0, 1)).toBeUndefined();
    expect(types(res.entries)).toEqual(["scare"]);
  });

  it("friendly fire: crushing into an ally kills the ally", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e1", 0, 2),
      piece("archer", P1, "mine", 0, 1),
    ]);
    const res = doAct(board, config, [0, 3], [0, 2], "scare");
    expect(at(res.board, 0, 1)).toBeUndefined();
  });

  it("crushing the enemy king into a piece is regicide", () => {
    const { board, config } = boardWith([
      K1(),
      piece("king", P2, "2-king-0", 0, 2),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e", 0, 1),
    ]);
    const res = doAct(board, config, [0, 3], [0, 2], "scare");
    expect(res.board.winner).toBe(P1);
    expect(res.board.phase).toBe("ended");
    expect(res.board.phaseComment).toBe("regicide");
  });

  it("crushing your own king loses the game", () => {
    const { board, config } = boardWith([
      K2(),
      piece("king", P1, "1-king-0", 0, 1),
      piece("ghost", P1, "g", 0, 4),
      piece("soldier", P2, "e", 0, 2),
    ]);
    const res = doAct(board, config, [0, 4], [0, 2], "scare");
    expect(res.board.winner).toBe(P2);
  });

  it("scaring the enemy king onto the Crown wins for the enemy", () => {
    const { board, config } = boardWith([
      K1(),
      piece("king", P2, "2-king-0", 0, 1),
      piece("ghost", P1, "g", 0, 3),
    ]);
    const res = doAct(board, config, [0, 3], [0, 1], "scare");
    expect(res.board.winner).toBe(P2);
    expect(res.board.phaseComment).toBe("crown");
  });

  it("scare spends mana and exhausts the ghost", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e", 0, 2),
    ]);
    const res = doAct(board, config, [0, 3], [0, 2], "scare");
    expect(res.board.actors[P1].mana).toBe(4);
    expect(res.board.pieces["g"].exhausted).toBe(1);
  });
});

describe("ghost fly", () => {
  it("flies 2 hexes over a blocking piece", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", 0, 3),
      piece("soldier", P2, "e", 0, 2),
    ]);
    const res = doAct(board, config, [0, 3], [0, 1], "fly");
    expect(at(res.board, 0, 1)?.id).toBe("g");
    expect(at(res.board, 0, 3)).toBeUndefined();
  });

  it("cannot fly 3 hexes (returns null, nothing logged)", () => {
    const { board, config } = boardWith([K1(), K2(), piece("ghost", P1, "g", 0, 4)]);
    const res = write(
      board,
      { by: P1, action: actionOf("fly", hex(0, 4), hex(0, 1)) },
      { config, now: 2000, rng: () => 0.99 }
    );
    expect(res).toBeNull();
  });
});

describe("crown", () => {
  it("any piece may walk onto the Crown hex without winning", () => {
    const { board, config } = boardWith([K1(), K2(), piece("soldier", P1, "s", 0, 1)]);
    const res = doAct(board, config, [0, 1], [0, 0], "walk");
    expect(at(res.board, 0, 0)?.id).toBe("s");
    expect(res.board.winner).toBeNull();
  });

  it("a king walking onto the Crown wins", () => {
    const { board, config } = boardWith([piece("king", P1, "1-king-0", 0, 1), K2()]);
    const res = doAct(board, config, [0, 1], [0, 0], "walk");
    expect(res.board.winner).toBe(P1);
    expect(res.board.phaseComment).toBe("crown");
  });

  it("a king can pull an enemy piece", () => {
    const { board, config } = boardWith([
      piece("king", P1, "1-king-0", 0, 1),
      K2(),
      piece("soldier", P2, "e", 0, -1),
    ]);
    expect(getLegalActions(board, hex(0, 1), config)).toContainEqual(
      expect.objectContaining({ actionId: "pull", to: hex(0, -1) })
    );
    const res = doAct(board, config, [0, 1], [0, -1], "pull");
    expect(at(res.board, 0, 0)?.id).toBe("e");
    expect(at(res.board, 0, -1)).toBeUndefined();
  });
});

describe("trampolines", () => {
  it("walking onto a trampoline jumps to the landing hex", () => {
    const { board, config } = boardWith([K1(), K2(), piece("soldier", P1, "s", -2, 1)]);
    const res = doAct(board, config, [-2, 1], [-3, 1], "walk");
    expect(at(res.board, 0, 1)?.id).toBe("s");
    expect(at(res.board, -3, 1)).toBeUndefined();
    expect(types(res.entries)).toEqual(["walk", "jump"]);
  });

  it("the landing hex occupant is destroyed, whoever owns it", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("soldier", P1, "s", -2, 1),
      piece("archer", P1, "ally", 0, 1),
    ]);
    const res = doAct(board, config, [-2, 1], [-3, 1], "walk");
    expect(at(res.board, 0, 1)?.id).toBe("s");
    expect(res.board.pieces["ally"]).toBeUndefined();
    expect(types(res.entries)).toEqual(["walk", "jump"]);
  });

  it("scare onto a trampoline triggers the jump", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("ghost", P1, "g", -1, 1),
      piece("soldier", P2, "e", -2, 1),
    ]);
    const res = doAct(board, config, [-1, 1], [-2, 1], "scare");
    expect(at(res.board, 0, 1)?.id).toBe("e");
  });

  it("caps trampoline loops at MAX_QUEUE_ACTIONS", () => {
    const map = standardMap().map((c) => {
      if (key(c.hex) === "0,1") return { hex: c.hex, type: "trampoline" as const, to: hex(1, 1) };
      if (key(c.hex) === "1,1") return { hex: c.hex, type: "trampoline" as const, to: hex(0, 1) };
      return c;
    });
    const { board, config } = boardWith([K1(), K2(), piece("soldier", P1, "s", -1, 1)], { map });
    const res = doAct(board, config, [-1, 1], [0, 1], "walk");
    expect(res.entries.length).toBe(MAX_QUEUE_ACTIONS);
  });
});

describe("mana pickup", () => {
  it("walking onto the pickup collects it: +3 mana capped at max, does not block LOS", () => {
    const { board, config } = boardWith([K1(), K2(), piece("soldier", P1, "s", 0, 3)], {
      pickup: hex(0, 2),
      mana: 1,
      maxMana: 6,
    });
    expect(hasLineOfSight(board, hex(0, 3), hex(0, 1))).toBe(true);
    const res = doAct(board, config, [0, 3], [0, 2], "walk");
    expect(types(res.entries)).toEqual(["walk", "manaCollect"]);
    expect(res.board.actors[P1].mana).toBe(3);
    expect(manaAt(res.board, hex(0, 2))).toBeUndefined();
    expect(res.board.actors[GAME_ACTOR].spawner?.cooldown).toBeGreaterThan(0);
  });

  it("end of turn spawns a mana pickup when rng succeeds", () => {
    const { board, config } = boardWith([K1(), K2()], { cooldown: 0 });
    const res = write(board, { by: P1, action: endTurn() }, { config, now: 2000, rng: () => 0 });
    expect(res).not.toBeNull();
    expect(types(res!.entries)).toEqual(["endTurn", "pieceSpawn"]);
    expect(Object.values(res!.board.pieces).some((p) => p.type === "mana")).toBe(true);
    expect(fold(board, res!.entries)).toEqual(res!.board);
  });

  it("manaCollect on a missing pickup is rejected", () => {
    const { board, config } = boardWith([K1(), K2()]);
    const res = write(
      board,
      { by: GAME_ACTOR, action: manaCollect("missing", P1) },
      { config, now: 2000, rng: () => 0.99 }
    );
    expect(res).toBeNull();
  });

  it("spawns nothing during cooldown and advances turn", () => {
    const { board, config } = boardWith([K1(), K2()], { cooldown: 2 });
    const res = write(board, { by: P1, action: endTurn() }, { config, now: 2000, rng: () => 0 });
    expect(res).not.toBeNull();
    expect(types(res!.entries)).toEqual(["endTurn"]);
    expect(res!.board.actors[GAME_ACTOR].spawner?.cooldown).toBe(1);
    expect(res!.board.actorTurn).toBe(P2);
    expect(res!.board.actors[P2].turns).toBe(2);
  });
});

describe("initial setup", () => {
  it("setup emits cells, pieces (kings first), then gameStart", () => {
    const ctx = { config: DEFAULT_CONFIG, now: 1000, rng: () => 0.42 };
    const writes = setup(ctx);
    expect(writes.every((w) => w.by === GAME_ACTOR)).toBe(true);
    const result = createGame(ctx);
    expect(result.board.phase).toBe("playing");
    expect(result.board.actorTurn).toBe(P1);
    expect(fold(EMPTY_BOARD, result.entries)).toEqual(result.board);
    const kings = Object.values(result.board.pieces).filter((p) => p.type === "king");
    expect(kings.map((k) => k.owner).sort()).toEqual([P1, P2]);
    const pieceSpawns = result.entries.filter((e) => e.action.id === "pieceSpawn");
    expect(
      pieceSpawns
        .slice(0, 2)
        .every((e) => e.action.id === "pieceSpawn" && e.action.piece.type === "king")
    ).toBe(true);
    expect(result.entries[result.entries.length - 1].action.id).toBe("gameStart");
  });
});

describe("swap & strike", () => {
  it("swaps two pieces and wins if king lands on Crown", () => {
    const { board, config } = boardWith([
      piece("king", P1, "1-king-0", 0, 1),
      K2(),
      piece("witch", P1, "w", 1, 1),
      piece("soldier", P2, "e", 0, 0),
    ]);
    const res = doAct(board, config, [1, 1], [0, 1], "swap", [0, 0]);
    expect(res.board.winner).toBe(P1);
    expect(res.board.phaseComment).toBe("crown");
  });

  it("rejects swap with out-of-range second piece", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("witch", P1, "w", 0, 3),
      piece("soldier", P1, "a", 1, 2),
      piece("soldier", P2, "far", 4, -3),
    ]);
    const res = write(
      board,
      { by: P1, action: actionOf("swap", hex(0, 3), hex(1, 2), hex(4, -3)) },
      { config, now: 2000, rng: () => 0.99 }
    );
    expect(res).toBeNull();
  });

  it("assassin strikes onto target hex", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("assassin", P1, "x", 0, 3),
      piece("soldier", P2, "e", 2, 1),
    ]);
    const res = doAct(board, config, [0, 3], [2, 1], "strike");
    expect(at(res.board, 2, 1)?.id).toBe("x");
    expect(at(res.board, 0, 3)).toBeUndefined();
  });
});

describe("resign, timeout, and invalid inputs", () => {
  it("resign ends the game for the opponent", () => {
    const { board, config } = boardWith([K1(), K2()]);
    const res = write(board, { by: P2, action: resign() }, { config, now: 2000, rng: () => 0.99 });
    expect(res).not.toBeNull();
    expect(res!.board.phase).toBe("ended");
    expect(res!.board.winner).toBe(P1);
    expect(res!.board.phaseComment).toBe("resign");
    expect(fold(board, res!.entries)).toEqual(res!.board);
  });

  it("timeout forfeits when onTimeout is forfeit", () => {
    const { board, config } = boardWith([K1(), K2()], { onTimeout: "forfeit" });
    const res = write(
      board,
      { by: GAME_ACTOR, action: timeout(P1) },
      { config, now: 5000, rng: () => 0.99 }
    );
    expect(res).not.toBeNull();
    expect(res!.board.phase).toBe("ended");
    expect(res!.board.winner).toBe(P2);
    expect(res!.board.phaseComment).toBe("timeout");
  });

  it("timeout advances turn when onTimeout is endTurn", () => {
    const { board, config } = boardWith([K1(), K2()], { onTimeout: "endTurn", turnMs: 10_000 });
    const res = write(
      board,
      { by: GAME_ACTOR, action: timeout(P1) },
      { config, now: 5000, rng: () => 0.99 }
    );
    expect(res).not.toBeNull();
    expect(res!.board.phase).toBe("playing");
    expect(res!.board.actorTurn).toBe(P2);
    expect(res!.board.turnDeadline).toBe(15_000);
  });

  it("rejects out-of-range melee, wrong turn, and ended games", () => {
    const { board, config } = boardWith([
      K1(),
      K2(),
      piece("soldier", P1, "s", 0, 3),
      piece("soldier", P2, "e", 0, 0),
    ]);
    // Out of range melee
    expect(
      write(
        board,
        { by: P1, action: actionOf("melee", hex(0, 3), hex(0, 0)) },
        { config, now: 2000, rng: () => 0.99 }
      )
    ).toBeNull();
    // Wrong actor
    expect(
      write(board, { by: P2, action: endTurn() }, { config, now: 2000, rng: () => 0.99 })
    ).toBeNull();
    // Ended game
    const ended = write(
      board,
      { by: P1, action: resign() },
      { config, now: 2000, rng: () => 0.99 }
    )!;
    expect(
      write(ended.board, { by: P2, action: endTurn() }, { config, now: 3000, rng: () => 0.99 })
    ).toBeNull();
    // Stale jump rejected
    expect(
      write(
        board,
        { by: GAME_ACTOR, action: jump("missing", hex(0, 0), hex(0, 1)) },
        { config, now: 2000, rng: () => 0.99 }
      )
    ).toBeNull();
  });

  it("annihilation wins when the last non-king piece dies", () => {
    const { board, config } = boardWith([
      piece("soldier", P1, "a", 0, 0),
      piece("soldier", P2, "b", 0, 1),
    ]);
    const res = doAct(board, config, [0, 0], [0, 1], "melee");
    expect(res.board.winner).toBe(P1);
    expect(res.board.phaseComment).toBe("annihilation");
  });
});
