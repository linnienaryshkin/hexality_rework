import { key } from "./hex";
import type { Hex } from "./hex";
import { Piece, PlayerId } from "./pieces";

export interface GameState {
  board: Map<string, Piece>;
  stones: Map<string, number>;
  swamps: Set<string>;
  mana: [number, number];
  maxMana: [number, number];
  usedThisTurn: Map<string, number>;
  guardedUntilTurn: Map<string, number>;
  lockedUntilTurn: Map<string, number>;
  inspiredThisTurn: Set<string>;
  warDrumActive: Set<string>;
  turn: number;
  currentPlayer: PlayerId;
  winner: PlayerId | null;
}

export function placePiece(state: GameState, h: Hex, piece: Piece): GameState {
  const board = new Map(state.board);
  board.set(key(h), piece);
  return { ...state, board };
}

export function removePiece(state: GameState, h: Hex): GameState {
  const board = new Map(state.board);
  board.delete(key(h));
  return { ...state, board };
}

export function pieceAt(state: GameState, h: Hex): Piece | undefined {
  return state.board.get(key(h));
}

export function spendMana(state: GameState, amount: number): GameState {
  const mana = [...state.mana] as [number, number];
  mana[state.currentPlayer] -= amount;
  return { ...state, mana };
}

// Keys are "${pieceId}:${abilityId}" or "${pieceId}:move"
export function recordUse(state: GameState, pieceId: string, action: string): GameState {
  const usedThisTurn = new Map(state.usedThisTurn);
  const k = `${pieceId}:${action}`;
  usedThisTurn.set(k, (usedThisTurn.get(k) ?? 0) + 1);
  return { ...state, usedThisTurn };
}

export function useCount(state: GameState, pieceId: string, action: string): number {
  return state.usedThisTurn.get(`${pieceId}:${action}`) ?? 0;
}

export function setStoneHp(state: GameState, h: Hex, hp: number): GameState {
  const stones = new Map(state.stones);
  if (hp <= 0) {
    stones.delete(key(h));
  } else {
    stones.set(key(h), hp);
  }
  return { ...state, stones };
}

export function damageStone(state: GameState, h: Hex): GameState {
  const k = key(h);
  const hp = state.stones.get(k);
  if (hp === undefined) return state;
  return setStoneHp(state, h, hp - 1);
}

export function guardPiece(state: GameState, pieceId: string, untilTurn: number): GameState {
  const guardedUntilTurn = new Map(state.guardedUntilTurn);
  guardedUntilTurn.set(pieceId, untilTurn);
  return { ...state, guardedUntilTurn };
}

export function lockPiece(state: GameState, pieceId: string, untilTurn: number): GameState {
  const lockedUntilTurn = new Map(state.lockedUntilTurn);
  lockedUntilTurn.set(pieceId, untilTurn);
  return { ...state, lockedUntilTurn };
}

export function inspirePiece(state: GameState, pieceId: string): GameState {
  const inspiredThisTurn = new Set(state.inspiredThisTurn);
  inspiredThisTurn.add(pieceId);
  return { ...state, inspiredThisTurn };
}

export function isGuarded(state: GameState, pieceId: string): boolean {
  const until = state.guardedUntilTurn.get(pieceId);
  return until !== undefined && state.turn <= until;
}

export function isLocked(state: GameState, pieceId: string): boolean {
  const until = state.lockedUntilTurn.get(pieceId);
  return until !== undefined && state.turn <= until;
}

export function isInspired(state: GameState, pieceId: string): boolean {
  return state.inspiredThisTurn.has(pieceId);
}

export function consumeInspiration(state: GameState, pieceId: string): GameState {
  const inspiredThisTurn = new Set(state.inspiredThisTurn);
  inspiredThisTurn.delete(pieceId);
  return { ...state, inspiredThisTurn };
}

export function setWarDrum(state: GameState, pieceIds: string[]): GameState {
  const warDrumActive = new Set(state.warDrumActive);
  for (const id of pieceIds) warDrumActive.add(id);
  return { ...state, warDrumActive };
}
