import { describe, it, expect } from "vitest";
import { hex, key } from "./hex";
import { createInitialState, getLegalActions, actionAt } from "./game";
import type { GameState } from "./state";
import type { Piece } from "./pieces";

function piece(type: Piece["type"], owner: 0 | 1, id: string): Piece {
  return { id, type, role: type === "king" ? "king" : "unit", owner };
}

function emptyState(pieces: [number, number, Piece][]): GameState {
  const base = createInitialState();
  const board = new Map<string, Piece>();
  for (const [q, r, p] of pieces) board.set(key(hex(q, r)), p);
  return { ...base, board, mana: [6, 6], maxMana: [6, 6], stones: new Set() };
}

describe("action priority", () => {
  it("assassin: melee beats strike on an adjacent enemy", () => {
    const state = emptyState([
      [0, 3, piece("assassin", 0, "0-assassin-0")],
      [1, 3, piece("soldier", 1, "1-soldier-0")],
      [0, -3, piece("king", 1, "1-king-0")],
      [0, 4, piece("king", 0, "0-king-0")],
    ]);
    const primary = actionAt(getLegalActions(state, hex(0, 3)), hex(1, 3));
    expect(primary?.actionId).toBe("melee");
    expect(primary?.cost).toBe(1);
  });

  it("assassin: strike is used when melee can't reach", () => {
    const state = emptyState([
      [0, 3, piece("assassin", 0, "0-assassin-0")],
      [2, 1, piece("soldier", 1, "1-soldier-0")],
      [0, -3, piece("king", 1, "1-king-0")],
      [0, 4, piece("king", 0, "0-king-0")],
    ]);
    const primary = actionAt(getLegalActions(state, hex(0, 3)), hex(2, 1));
    expect(primary?.actionId).toBe("strike");
  });

  it("produces at most one action per target hex", () => {
    const state = emptyState([
      [0, 3, piece("assassin", 0, "0-assassin-0")],
      [1, 3, piece("soldier", 1, "1-soldier-0")],
      [0, -3, piece("king", 1, "1-king-0")],
      [0, 4, piece("king", 0, "0-king-0")],
    ]);
    const primary = getLegalActions(state, hex(0, 3));
    const keys = primary.map((a) => key(a.to));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("walk destinations are untouched", () => {
    const state = emptyState([
      [0, 3, piece("soldier", 0, "0-soldier-0")],
      [0, -3, piece("king", 1, "1-king-0")],
      [0, 4, piece("king", 0, "0-king-0")],
    ]);
    const primary = getLegalActions(state, hex(0, 3));
    expect(primary.every((a) => a.actionId === "walk")).toBe(true);
    expect(primary.length).toBeGreaterThan(0);
  });
});
