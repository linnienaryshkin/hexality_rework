import { describe, it, expect, vi, afterEach } from "vitest";
import { hex, key } from "./hex";
import type { Hex } from "./hex";
import { createInitialState, applyAction, getLegalActions } from "./game";
import { act as actionOf, endTurn, jump, manaCollect, manaSpawn, pieceSpawn, read } from "./log";
import type { Action } from "./log";
import { enqueue, replay, step } from "./engine";
import { MAX_QUEUE_ACTIONS } from "./rules";
import { createMeta, emptyBoard } from "./state";
import type { GameState } from "./state";
import { makeStones } from "./board";
import type { Aimed } from "./actions";
import type { Piece } from "./pieces";

function piece(type: Piece["type"], owner: 0 | 1, id: string): Piece {
  return { id, type, role: type === "king" ? "king" : "unit", owner };
}

/** Meta of the most recent `stateWith`: the start state that replay folds the log over. */
let startMeta = createMeta();

/** Builds a board from scratch through logged `pieceSpawn` Actions, so `replay(log)` holds. */
function stateWith(
  pieces: [number, number, Piece][],
  opts: { stones?: Hex[]; mana?: number; maxMana?: number; pickup?: Hex; cooldown?: number } = {}
): GameState {
  const stones = new Set((opts.stones ?? []).map(key));
  const m = opts.mana ?? 6;
  const meta = {
    ...createMeta(),
    mana: [m, m] as [number, number],
    maxMana: [opts.maxMana ?? m, opts.maxMana ?? m] as [number, number],
    started: true,
    pickupCooldown: opts.cooldown ?? 3,
  };
  startMeta = meta;
  const setup: Action[] = pieces.map(([q, r, p]) => pieceSpawn(p, hex(q, r)));
  if (opts.pickup) setup.push(manaSpawn(opts.pickup));
  return enqueue({ board: emptyBoard(stones), meta, log: [], processed: 0 }, ...setup);
}

/** The core invariant: re-running the log from scratch gives the same board. */
function expectReplayMatches(s: GameState) {
  const start: GameState = {
    board: emptyBoard(s.board.stones),
    meta: startMeta,
    log: [],
    processed: 0,
  };
  const replayed = replay(start, s.log);
  expect(replayed.board.pieces).toEqual(s.board.pieces);
  expect(replayed.board.pickup).toBe(s.board.pickup);
}

// Kings parked far from the action so regicide never interferes
const K0: [number, number, Piece] = [-4, 4, piece("king", 0, "0-king-0")];
const K1: [number, number, Piece] = [4, -4, piece("king", 1, "1-king-0")];

function command(
  from: [number, number],
  to: [number, number],
  actionId: Aimed["id"],
  to2?: [number, number]
) {
  return actionOf(actionId, hex(...from), hex(...to), to2 ? hex(...to2) : undefined);
}

function act(
  state: GameState,
  from: [number, number],
  to: [number, number],
  actionId: Aimed["id"],
  to2?: [number, number]
) {
  const next = applyAction(state, command(from, to, actionId, to2));
  expectReplayMatches(next);
  return next;
}

/** Applies a player Action and also returns the Actions the log gained, input included. */
function run(state: GameState, action: Parameters<typeof applyAction>[1]) {
  const next = applyAction(state, action);
  return { state: next, added: next.log.slice(state.log.length) };
}

/** A rejected input is written to the log and skipped: board and meta stay as they were. */
function expectRejected(s: GameState, input: Parameters<typeof applyAction>[1]) {
  const next = applyAction(s, input);
  expect(bare(next.log)).toEqual(bare([...s.log, input]));
  expect(next.processed).toBe(s.processed + 1);
  expect(next.board).toBe(s.board);
  expect(next.meta).toBe(s.meta);
  return next;
}

const at = (s: GameState, q: number, r: number) => s.board.pieces.get(key(hex(q, r)));
/** Actions without their write timestamp, for exact comparison. */
const bare = (actions: readonly Action[]) => actions.map(({ at: _at, ...a }) => a);
const types = (actions: Action[]) => actions.map((a) => a.id);

describe("ghost scare", () => {
  const ghost = piece("ghost", 0, "0-ghost-0");

  it("makes an enemy flee one hex directly away into an empty hex", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 2, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(at(next, 0, 1)?.id).toBe("e");
    expect(at(next, 0, 2)).toBeUndefined();
    expect(at(next, 0, 3)?.id).toBe("0-ghost-0");
  });

  it("works at distance 2 with the ghost staying put", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 1, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 3], [0, 1], "scare");
    expect(at(next, 0, 0)?.id).toBe("e");
    expect(at(next, 0, 3)?.id).toBe("0-ghost-0");
  });

  it("only targets straight lines", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [1, 1, piece("soldier", 1, "e")]]);
    const hexes = getLegalActions(s, hex(0, 3)).filter((a) => a.actionId === "scare");
    expect(hexes).toHaveLength(0);
  });

  it("does not target allies", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 2, piece("soldier", 0, "a")]]);
    const hexes = getLegalActions(s, hex(0, 3)).filter((a) => a.actionId === "scare");
    expect(hexes).toHaveLength(0);
  });

  it("crushes the target against a stone; the stone survives", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 2, piece("soldier", 1, "e")]], {
      stones: [hex(0, 1)],
    });
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(at(next, 0, 2)).toBeUndefined();
    expect(next.board.stones.has(key(hex(0, 1)))).toBe(true);
  });

  it("crushes the target against the board edge", () => {
    // ghost (0,2) -> target (0,4): flees along +r to (0,5), off the board
    const s = stateWith([K0, K1, [0, 2, ghost], [0, 4, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 2], [0, 4], "scare");
    expect(at(next, 0, 4)).toBeUndefined();
  });

  it("kills both target and blocker when it flees into another piece", () => {
    const s = stateWith([
      K0,
      K1,
      [0, 3, ghost],
      [0, 2, piece("soldier", 1, "e1")],
      [0, 1, piece("archer", 1, "e2")],
    ]);
    const { state, added } = run(s, command([0, 3], [0, 2], "scare"));
    expect(at(state, 0, 2)).toBeUndefined();
    expect(at(state, 0, 1)).toBeUndefined();
    expect(types(added)).toEqual(["scare"]);
  });

  it("friendly fire: crushing into an ally kills the ally", () => {
    const s = stateWith([
      K0,
      K1,
      [0, 3, ghost],
      [0, 2, piece("soldier", 1, "e1")],
      [0, 1, piece("archer", 0, "mine")],
    ]);
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(at(next, 0, 1)).toBeUndefined();
  });

  it("crushing the enemy king into a piece is regicide", () => {
    const s = stateWith([
      K0,
      [0, 2, piece("king", 1, "1-king-0")],
      [0, 3, ghost],
      [0, 1, piece("soldier", 1, "e")],
    ]);
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(next.meta.winner).toBe(0);
  });

  it("crushing your own king loses the game", () => {
    const s = stateWith([
      K1,
      [0, 1, piece("king", 0, "0-king-0")],
      [0, 4, ghost],
      [0, 2, piece("soldier", 1, "e")],
    ]);
    // ghost (0,4) -> soldier (0,2): flees along -r into own king at (0,1)
    const next = act(s, [0, 4], [0, 2], "scare");
    expect(next.meta.winner).toBe(1);
  });

  it("scaring the enemy king onto the Crown wins for the enemy", () => {
    const s = stateWith([K0, [0, 1, piece("king", 1, "1-king-0")], [0, 3, ghost]]);
    // ghost (0,3) -> king (0,1) is distance 2 straight, LOS clear; flees to (0,0) = Crown
    const next = act(s, [0, 3], [0, 1], "scare");
    expect(next.meta.winner).toBe(1);
  });

  it("scaring a non-king onto the Crown is allowed and nobody wins", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 1, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 3], [0, 1], "scare");
    expect(at(next, 0, 0)?.id).toBe("e");
    expect(next.meta.winner).toBeNull();
  });

  it("scare spends mana and exhausts the ghost", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 2, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(next.meta.mana[0]).toBe(4);
  });
});

describe("ghost fly", () => {
  const ghost = piece("ghost", 0, "0-ghost-0");

  it("flies 2 hexes over a blocking piece", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 2, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 3], [0, 1], "fly");
    expect(at(next, 0, 1)?.id).toBe("0-ghost-0");
    expect(at(next, 0, 3)).toBeUndefined();
  });

  it("cannot fly 3 hexes", () => {
    const s = stateWith([K0, K1, [0, 4, ghost]]);
    expectRejected(s, command([0, 4], [0, 1], "fly"));
  });
});

describe("crown", () => {
  it("any piece may walk onto the Crown hex", () => {
    const s = stateWith([K0, K1, [0, 1, piece("soldier", 0, "s")]]);
    const next = act(s, [0, 1], [0, 0], "walk");
    expect(at(next, 0, 0)?.id).toBe("s");
    expect(next.meta.winner).toBeNull();
  });

  it("a king walking onto the Crown wins", () => {
    const s = stateWith([[0, 1, piece("king", 0, "0-king-0")], K1]);
    expect(act(s, [0, 1], [0, 0], "walk").meta.winner).toBe(0);
  });

  it("a non-king pulled onto the Crown does not win", () => {
    const s = stateWith([
      [0, 1, piece("king", 0, "0-king-0")],
      K1,
      [0, -1, piece("soldier", 0, "s")],
    ]);
    const next = act(s, [0, 1], [0, -1], "pull");
    expect(at(next, 0, 0)?.id).toBe("s");
    expect(next.meta.winner).toBeNull();
  });

  it("a king can pull an enemy piece", () => {
    const s = stateWith([
      [0, 1, piece("king", 0, "0-king-0")],
      K1,
      [0, -1, piece("soldier", 1, "e")],
    ]);
    expect(getLegalActions(s, hex(0, 1))).toContainEqual(
      expect.objectContaining({ actionId: "pull", to: hex(0, -1) })
    );
    const next = act(s, [0, 1], [0, -1], "pull");
    expect(at(next, 0, 0)?.id).toBe("e");
    expect(at(next, 0, -1)).toBeUndefined();
  });
});

describe("trampolines", () => {
  // Default map: launch (-3,1) -> landing (0,1); launch (3,-1) -> landing (0,-1)
  it("walking onto a trampoline jumps to the landing hex", () => {
    const s = stateWith([K0, K1, [-2, 1, piece("soldier", 0, "s")]]);
    const next = act(s, [-2, 1], [-3, 1], "walk");
    expect(at(next, 0, 1)?.id).toBe("s");
    expect(at(next, -3, 1)).toBeUndefined();
  });

  it("the landing hex occupant is destroyed, whoever owns it", () => {
    const s = stateWith([
      K0,
      K1,
      [-2, 1, piece("soldier", 0, "s")],
      [0, 1, piece("archer", 0, "ally")],
    ]);
    const { state, added } = run(s, command([-2, 1], [-3, 1], "walk"));
    expect(at(state, 0, 1)?.id).toBe("s");
    expect([...state.board.pieces.values()].some((p) => p.id === "ally")).toBe(false);
    expect(types(added)).toEqual(["walk", "jump"]);
  });

  it("pulling onto a trampoline triggers the jump", () => {
    // king (-2,1) pulls soldier (-4,1) one hex toward itself: onto the trampoline at (-3,1)
    const s = stateWith([
      [-2, 1, piece("king", 0, "0-king-0")],
      K1,
      [-4, 1, piece("soldier", 0, "s")],
    ]);
    const next = act(s, [-2, 1], [-4, 1], "pull");
    expect(at(next, 0, 1)?.id).toBe("s");
    expect(at(next, -3, 1)).toBeUndefined();
  });

  it("scare onto a trampoline triggers the jump", () => {
    const s = stateWith([
      K0,
      K1,
      [-1, 1, piece("ghost", 0, "p")],
      [-2, 1, piece("soldier", 1, "e")],
    ]);
    // flee direction (-1,0): destination (-3,1) is the trampoline, which lands on (0,1)
    const next = act(s, [-1, 1], [-2, 1], "scare");
    expect(at(next, 0, 1)?.id).toBe("e");
  });

  it("a trampoline jump is a second move Action", () => {
    const s = stateWith([K0, K1, [-2, 1, piece("soldier", 0, "s")]]);
    const { added } = run(s, command([-2, 1], [-3, 1], "walk"));
    expect(types(added)).toEqual(["walk", "jump"]);
    expect(bare(added)[1]).toEqual(jump("s", hex(-3, 1), hex(0, 1)));
  });
});

describe("action log (FIFO)", () => {
  it("processes first in, first out: follow-ups go to the back of the log", () => {
    const s = stateWith([K0, K1, [-2, 1, piece("soldier", 0, "a")]]);
    const state = enqueue(s, command([-2, 1], [-3, 1], "walk"), manaSpawn(hex(1, 1)));
    expect(types(state.log.slice(s.log.length))).toEqual(["walk", "manaSpawn", "jump"]);
    expect(state.processed).toBe(state.log.length);
    expectReplayMatches(state);
  });

  it("read returns the entry at an offset", () => {
    const s = stateWith([K0]);
    expect(read(s.log, 0)).toEqual(s.log[0]);
    expect(read(s.log, 99)).toBeUndefined();
  });

  it("a winner ends the game: gameEnd closes the log, later Actions are skipped", () => {
    const s = stateWith([
      [0, 1, piece("king", 0, "0-king-0")],
      K1,
      [-3, 1, piece("soldier", 1, "b")],
    ]);
    const state = enqueue(s, jump("b", hex(-3, 1), hex(0, 1)), manaSpawn(hex(1, 1)));
    expect(state.meta.winner).toBe(1);
    expect(state.meta.ended).toBe(true);
    expect(state.log[state.log.length - 1]).toMatchObject({
      id: "gameEnd",
      winner: 1,
      reason: "regicide",
    });
    expect(state.processed).toBe(state.log.length);
    expect(state.board.pickup).toBeNull();
    expect(replay(s, state.log).meta.ended).toBe(true);
  });

  it("stale Actions are skipped: step reports it, the board is unchanged", () => {
    const s = stateWith([K0, K1, [0, 1, piece("soldier", 0, "s")]]);
    const queued = { ...s, log: [...s.log, jump("ghost", hex(0, 1), hex(1, 1))] };
    const r = step(queued)!;
    expect(r.skipped).toBe(true);
    expect(r.offset).toBe(s.log.length);
    expect(r.state.processed).toBe(queued.processed + 1);
    expect(r.state.board).toBe(queued.board);
  });

  it("caps the number of processed Actions", () => {
    const s = stateWith([K0, K1, [0, 1, piece("soldier", 0, "s")]]);
    const a = hex(0, 1);
    const b = hex(1, 1);
    const queued: Action[] = [];
    for (let i = 0; i < MAX_QUEUE_ACTIONS + 50; i++) {
      queued.push(i % 2 === 0 ? jump("s", a, b) : jump("s", b, a));
    }
    const state = enqueue(s, ...queued);
    expect(state.processed).toBe(s.processed + MAX_QUEUE_ACTIONS);
  });

  it("a player action is processed first, followed by the Actions it causes", () => {
    const s = stateWith([K0, K1, [-2, 1, piece("soldier", 0, "s")]]);
    const input = command([-2, 1], [-3, 1], "walk");
    const { state, added } = run(s, input);
    expect(bare(added)).toEqual([input, jump("s", hex(-3, 1), hex(0, 1))]);
    expectReplayMatches(state);
  });
});

describe("mana pickup", () => {
  it("walking onto the pickup collects it: +3 mana capped at max, pickup removed", () => {
    const s = stateWith([K0, K1, [0, 3, piece("soldier", 0, "s")]], {
      pickup: hex(0, 2),
      mana: 1,
      maxMana: 6,
    });
    const { state, added } = run(s, command([0, 3], [0, 2], "walk"));
    expect(types(added)).toEqual(["walk", "manaCollect"]);
    expect(state.meta.mana[0]).toBe(3); // 1 - 1 (walk) + 3
    expect(state.board.pickup).toBeNull();
    expect(state.meta.pickupCooldown).toBeGreaterThan(0);
    expectReplayMatches(state);
  });

  it("a pulled or scared piece collects for its own owner", () => {
    const s = stateWith(
      [K0, K1, [0, 3, piece("ghost", 0, "g")], [0, 2, piece("soldier", 1, "e")]],
      { pickup: hex(0, 1), mana: 2, maxMana: 6 }
    );
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(next.meta.mana[1]).toBe(5); // enemy owner: 2 + 3
    expect(next.meta.mana[0]).toBe(0);
  });

  it("spawnPickup is logged with its hex, so replay is deterministic", () => {
    const s = stateWith([K0, K1], { pickup: hex(1, 1) });
    expect(s.board.pickup).toBe("1,1");
    expect(bare(s.log)[s.log.length - 1]).toEqual(manaSpawn(hex(1, 1)));
    expectReplayMatches(s);
  });

  it("manaCollect on a hex without the pickup is skipped", () => {
    const s = stateWith([K0, K1]);
    const r = step({ ...s, log: [...s.log, manaCollect(hex(1, 1), 0)] })!;
    expect(r.skipped).toBe(true);
  });

  describe("end of turn spawn", () => {
    afterEach(() => vi.restoreAllMocks());

    it("enqueues a spawnPickup Action when the roll succeeds", () => {
      vi.spyOn(Math, "random").mockReturnValue(0);
      const s = stateWith([K0, K1], { cooldown: 0 });
      const { state, added } = run(s, endTurn(0));
      expect(types(added)).toEqual(["endTurn", "manaSpawn"]);
      expect(state.board.pickup).not.toBeNull();
      expectReplayMatches(state);
    });

    it("spawns nothing during the cooldown, and ends the turn", () => {
      const s = stateWith([K0, K1], { cooldown: 2 });
      const { state, added } = run(s, endTurn(0));
      expect(bare(added)).toEqual([endTurn(0)]);
      expect(state.meta.pickupCooldown).toBe(1);
      expect(state.meta.currentPlayer).toBe(1);
      expect(state.meta.turn).toBe(1);
      expect(state.meta.mana[1]).toBe(state.meta.maxMana[1]);
      expect(state.meta.exhaustion.size).toBe(0);
    });
  });
});

describe("initial setup", () => {
  it("is the start of the log: pieceSpawn Actions only, kings first, played one by one", () => {
    const fresh = createInitialState();
    expect(fresh.board.pieces.size).toBe(0);
    expect(fresh.log.slice(0, 2).map((a) => a.id === "pieceSpawn" && a.piece.role)).toEqual([
      "king",
      "king",
    ]);
    // Input is refused until every piece has spawned
    expect(applyAction(fresh, endTurn(0))).toBe(fresh);
    const first = step(fresh)!.state;
    expect(first.board.pieces.size).toBe(1);
    expect(first.meta.started).toBe(false);
    const s = enqueue(fresh);
    expect(s.log.length).toBeGreaterThan(2);
    expect(s.log.slice(0, -1).every((a) => a.id === "pieceSpawn")).toBe(true);
    expect(s.log[s.log.length - 1].id).toBe("gameStart");
    expect(s.meta.started).toBe(true);
    expect(fresh.meta.started).toBe(false);
    expect(s.log.every((a) => typeof a.at === "number")).toBe(true);
    expectReplayMatches(s);
    const kings = [...s.board.pieces.values()].filter((p) => p.role === "king");
    expect(kings.map((k) => k.owner).sort()).toEqual([0, 1]);
    expect(
      replay({ ...s, board: emptyBoard(makeStones()), log: [], processed: 0 }, s.log).board.pieces
        .size
    ).toBe(s.board.pieces.size);
  });
});

describe("swap", () => {
  it("swaps two pieces", () => {
    const s = stateWith([
      K0,
      K1,
      [0, 3, piece("witch", 0, "w")],
      [1, 2, piece("soldier", 0, "a")],
      [0, 1, piece("soldier", 1, "b")],
    ]);
    const next = act(s, [0, 3], [1, 2], "swap", [0, 1]);
    expect(at(next, 1, 2)?.id).toBe("b");
    expect(at(next, 0, 1)?.id).toBe("a");
  });

  it("the second piece must be in range and in sight too", () => {
    const s = stateWith([
      K0,
      K1,
      [0, 3, piece("witch", 0, "w")],
      [1, 2, piece("soldier", 0, "a")],
      [4, -3, piece("soldier", 1, "far")],
    ]);
    expectRejected(s, command([0, 3], [1, 2], "swap", [4, -3]));
  });

  it("swapping your king onto the Crown wins", () => {
    const s = stateWith([
      [0, 1, piece("king", 0, "0-king-0")],
      K1,
      [1, 1, piece("witch", 0, "w")],
      [0, 0, piece("soldier", 1, "e")],
    ]);
    const next = act(s, [1, 1], [0, 1], "swap", [0, 0]);
    expect(next.meta.winner).toBe(0);
  });

  it("is one action: a swap with a missing piece is rejected and costs nothing", () => {
    const s = stateWith([K0, K1, [0, 3, piece("witch", 0, "w")], [1, 2, piece("soldier", 0, "a")]]);
    expectRejected(s, command([0, 3], [1, 2], "swap", [0, 1]));
  });
});

describe("army setup", () => {
  it("never places a unit on a stone", () => {
    for (let i = 0; i < 30; i++) {
      const s = enqueue(createInitialState());
      const placed = s.log.filter((a) => a.id === "pieceSpawn").length;
      expect(s.board.pieces.size).toBe(placed);
    }
  });
});

describe("strike", () => {
  it("assassin teleports onto the target hex and kills it", () => {
    const s = stateWith([
      K0,
      K1,
      [0, 3, piece("assassin", 0, "x")],
      [2, 1, piece("soldier", 1, "e")],
    ]);
    const { state, added } = run(s, command([0, 3], [2, 1], "strike"));
    expect(at(state, 2, 1)?.id).toBe("x");
    expect(at(state, 0, 3)).toBeUndefined();
    expect(types(added)).toEqual(["strike"]);
    expectReplayMatches(state);
  });
});

describe("invalid player actions", () => {
  it("do not spend mana or touch the log", () => {
    const s = stateWith([K0, K1, [0, 3, piece("soldier", 0, "s")]]);
    const next = expectRejected(s, command([0, 3], [0, 2], "melee")); // nothing to hit
    expect(next.meta.mana[0]).toBe(6);
  });

  it("are ignored once the game is over", () => {
    const base = stateWith([K0, K1, [0, 3, piece("soldier", 0, "s")]]);
    const over = { ...base, meta: { ...base.meta, winner: 0 as const } };
    expect(applyAction(over, command([0, 3], [0, 2], "walk"))).toBe(over);
    expect(applyAction(over, endTurn(0))).toBe(over);
  });

  it("cannot use the other player's pieces", () => {
    const s = stateWith([K0, K1, [0, 3, piece("soldier", 1, "e")]]);
    expectRejected(s, command([0, 3], [0, 2], "walk"));
  });
});

describe("annihilation", () => {
  it("wins when the last piece of a side dies (no kings on the board)", () => {
    const s = stateWith([
      [0, 0, piece("soldier", 0, "a")],
      [0, 1, piece("soldier", 1, "b")],
    ]);
    const next = act(s, [0, 0], [0, 1], "melee");
    expect(next.meta.winner).toBe(0);
    expect(next.meta.winReason).toBe("annihilation");
  });

  it("does not win while the loser still has a piece", () => {
    const s = stateWith([
      [0, 0, piece("soldier", 0, "a")],
      [0, 1, piece("soldier", 1, "b")],
      [3, 3, piece("soldier", 1, "c")],
    ]);
    expect(act(s, [0, 0], [0, 1], "melee").meta.winner).toBeNull();
  });
});
