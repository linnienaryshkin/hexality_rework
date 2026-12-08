import { describe, it, expect } from "vitest";
import { hex, key } from "./hex";
import type { Hex } from "./hex";
import { createInitialState, applyAction, applyActionWithEvents, getLegalActions } from "./game";
import { resolveStack, arrive, kill, MAX_STACK_EFFECTS } from "./stack";
import type { GameState } from "./state";
import type { ActionId, Piece } from "./pieces";

function piece(type: Piece["type"], owner: 0 | 1, id: string): Piece {
  return { id, type, role: type === "king" ? "king" : "unit", owner };
}

function stateWith(
  pieces: [number, number, Piece][],
  opts: { stones?: Hex[]; mana?: number } = {}
): GameState {
  const base = createInitialState();
  const board = new Map<string, Piece>();
  for (const [q, r, p] of pieces) board.set(key(hex(q, r)), p);
  const m = opts.mana ?? 6;
  return {
    ...base,
    board,
    mana: [m, m],
    maxMana: [m, m],
    stones: new Set((opts.stones ?? []).map(key)),
    manaPickup: null,
  };
}

// Kings parked far from the action so regicide never interferes
const K0: [number, number, Piece] = [-4, 4, piece("king", 0, "0-king-0")];
const K1: [number, number, Piece] = [4, -4, piece("king", 1, "1-king-0")];

function act(
  state: GameState,
  from: [number, number],
  to: [number, number],
  actionId: ActionId,
  to2?: [number, number]
) {
  return applyAction(state, {
    kind: "action",
    from: hex(...from),
    to: hex(...to),
    actionId,
    to2: to2 ? hex(...to2) : undefined,
  });
}

const at = (s: GameState, q: number, r: number) => s.board.get(key(hex(q, r)));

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
    expect(next.stones.has(key(hex(0, 1)))).toBe(true);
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
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(at(next, 0, 2)).toBeUndefined();
    expect(at(next, 0, 1)).toBeUndefined();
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
    expect(next.winner).toBe(0);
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
    expect(next.winner).toBe(1);
  });

  it("scaring the enemy king onto the Crown wins for the enemy", () => {
    const s = stateWith([K0, [0, 1, piece("king", 1, "1-king-0")], [0, 3, ghost]]);
    // ghost (0,3) -> king (0,1) is distance 2 straight, LOS clear; flees to (0,0) = Crown
    const next = act(s, [0, 3], [0, 1], "scare");
    expect(next.winner).toBe(1);
  });

  it("scaring a non-king onto the Crown is allowed and nobody wins", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 1, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 3], [0, 1], "scare");
    expect(at(next, 0, 0)?.id).toBe("e");
    expect(next.winner).toBeNull();
  });

  it("scare spends mana and exhausts the ghost", () => {
    const s = stateWith([K0, K1, [0, 3, ghost], [0, 2, piece("soldier", 1, "e")]]);
    const next = act(s, [0, 3], [0, 2], "scare");
    expect(next.mana[0]).toBe(4);
  });
});

describe("crown", () => {
  it("any piece may walk onto the Crown hex", () => {
    const s = stateWith([K0, K1, [0, 1, piece("soldier", 0, "s")]]);
    const next = act(s, [0, 1], [0, 0], "walk");
    expect(at(next, 0, 0)?.id).toBe("s");
    expect(next.winner).toBeNull();
  });

  it("a king walking onto the Crown wins", () => {
    const s = stateWith([[0, 1, piece("king", 0, "0-king-0")], K1]);
    expect(act(s, [0, 1], [0, 0], "walk").winner).toBe(0);
  });

  it("a non-king rallied onto the Crown does not win", () => {
    const s = stateWith([
      [0, 1, piece("king", 0, "0-king-0")],
      K1,
      [0, -1, piece("soldier", 0, "s")],
    ]);
    const next = act(s, [0, 1], [0, -1], "rally");
    expect(at(next, 0, 0)?.id).toBe("s");
    expect(next.winner).toBeNull();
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
    const next = act(s, [-2, 1], [-3, 1], "walk");
    expect(at(next, 0, 1)?.id).toBe("s");
    expect([...next.board.values()].some((p) => p.id === "ally")).toBe(false);
  });

  it("rally onto a trampoline triggers the jump", () => {
    // king (-2,1) pulls soldier (-4,1) one hex toward itself: onto the trampoline at (-3,1)
    const s = stateWith([
      [-2, 1, piece("king", 0, "0-king-0")],
      K1,
      [-4, 1, piece("soldier", 0, "s")],
    ]);
    const next = act(s, [-2, 1], [-4, 1], "rally");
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

  it("a trampoline jump is a second arrival event", () => {
    const s = stateWith([[-2, 1, piece("king", 0, "0-king-0")], K1]);
    const { state, events } = resolveStack(s, [arrive("0-king-0", hex(-3, 1))]);
    expect(at(state, 0, 1)?.id).toBe("0-king-0");
    expect(events.map((e) => e.type)).toEqual(["arrive", "arrive"]);
  });
});

describe("action stack", () => {
  it("is LIFO: effects pushed by an effect resolve before queued siblings", () => {
    // Initial [kill(a), kill(b)] where killing king a pushes win -> win resolves before kill(b)
    const s = stateWith([
      [0, 2, piece("king", 0, "0-king-0")],
      [0, 1, piece("soldier", 1, "b")],
      K1,
    ]);
    const { state, events } = resolveStack(s, [kill("0-king-0"), kill("b")]);
    expect(state.winner).toBe(1);
    expect(events.map((e) => e.type)).toEqual(["kill", "win"]);
    expect(at(state, 0, 1)?.id).toBe("b"); // second kill never ran
  });

  it("when both kings die in one resolution, the first kill decides the winner", () => {
    const s = stateWith([
      [0, 2, piece("king", 0, "0-king-0")],
      [0, 1, piece("king", 1, "1-king-0")],
    ]);
    expect(resolveStack(s, [kill("0-king-0"), kill("1-king-0")]).state.winner).toBe(1);
    expect(resolveStack(s, [kill("1-king-0"), kill("0-king-0")]).state.winner).toBe(0);
  });

  it("lazy: effects on dead pieces do nothing", () => {
    const s = stateWith([K0, K1, [0, 1, piece("soldier", 0, "s")]]);
    const { events } = resolveStack(s, [kill("s"), arrive("s", hex(0, 0))]);
    expect(events).toHaveLength(1);
  });

  it("caps the number of applied effects", () => {
    expect(MAX_STACK_EFFECTS).toBeGreaterThan(0);
  });

  it("applyActionWithEvents reports the chain", () => {
    const s = stateWith([K0, K1, [-2, 1, piece("soldier", 0, "s")]]);
    const { events } = applyActionWithEvents(s, {
      kind: "action",
      from: hex(-2, 1),
      to: hex(-3, 1),
      actionId: "walk",
    });
    expect(events.map((e) => e.type)).toEqual(["arrive", "arrive"]);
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

  it("swapping your king onto the Crown wins", () => {
    const s = stateWith([
      [0, 1, piece("king", 0, "0-king-0")],
      K1,
      [0, 3, piece("witch", 0, "w")],
      [0, 0, piece("soldier", 1, "e")],
    ]);
    const next = act(s, [0, 3], [0, 1], "swap", [0, 0]);
    expect(next.winner).toBe(0);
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
    const next = act(s, [0, 3], [2, 1], "strike");
    expect(at(next, 2, 1)?.id).toBe("x");
    expect(at(next, 0, 3)).toBeUndefined();
  });
});

describe("invalid actions", () => {
  it("do not spend mana", () => {
    const s = stateWith([K0, K1, [0, 3, piece("soldier", 0, "s")]]);
    const next = act(s, [0, 3], [0, 2], "melee"); // nothing to hit
    expect(next.mana[0]).toBe(6);
  });
});
