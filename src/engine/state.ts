import { key } from "./hex";
import type { Hex } from "./hex";
import { Piece, PlayerId } from "./pieces";

export interface GameState {
  board: Map<string, Piece>;
  stones: Set<string>;
  mana: [number, number];
  maxMana: [number, number];
  exhaustion: Map<string, number>;
  guardedUntilTurn: Map<string, number>;
  lockedUntilTurn: Map<string, number>;
  inspiredThisTurn: Set<string>;
  warDrumActive: Set<string>;
  turn: number;
  currentPlayer: PlayerId;
  winner: PlayerId | null;
  manaPickup: string | null;
  manaPickupCooldown: number;
  manaPickupDrought: number;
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

// Keys are "${pieceId}:${actionId}" e.g. "${pieceId}:walk" or "${pieceId}:melee"
export function recordExhaustion(state: GameState, pieceId: string, actionId: string): GameState {
  const exhaustion = new Map(state.exhaustion);
  const k = `${pieceId}:${actionId}`;
  exhaustion.set(k, (exhaustion.get(k) ?? 0) + 1);
  return { ...state, exhaustion };
}

export function exhaustFor(state: GameState, pieceId: string, actionId: string): number {
  return state.exhaustion.get(`${pieceId}:${actionId}`) ?? 0;
}

export function exhaustCount(state: GameState, pieceId: string): number {
  let total = 0;
  const prefix = pieceId + ":";
  for (const [k, v] of state.exhaustion) {
    if (k.startsWith(prefix)) total += v;
  }
  return total;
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
