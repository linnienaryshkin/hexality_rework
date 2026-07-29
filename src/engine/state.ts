import { key } from "./hex";
import type { Hex } from "./hex";
import { Piece, PlayerId } from "./pieces";

export interface GameState {
  board: Map<string, Piece>;        // hex key → piece
  stones: Set<string>;              // hex keys that are impassable
  swamps: Set<string>;              // hex keys that cost +1 move step to enter
  energy: [number, number];
  maxEnergy: [number, number];
  usedThisTurn: Map<string, number>; // piece id → times used this turn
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

export function spendEnergy(state: GameState, amount: number): GameState {
  const energy = [...state.energy] as [number, number];
  energy[state.currentPlayer] -= amount;
  return { ...state, energy };
}

export function recordUse(state: GameState, pieceId: string): GameState {
  const usedThisTurn = new Map(state.usedThisTurn);
  usedThisTurn.set(pieceId, (usedThisTurn.get(pieceId) ?? 0) + 1);
  return { ...state, usedThisTurn };
}

export function useCount(state: GameState, pieceId: string): number {
  return state.usedThisTurn.get(pieceId) ?? 0;
}
