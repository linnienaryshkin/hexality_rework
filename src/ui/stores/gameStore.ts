import { create } from "zustand";
import type { Board } from "@engine";

export interface GameStoreState {
  board: Board | null;
  log: unknown[];
  processed: number;
  currentPlayer: 0 | 1;
  mana: [number, number];
  maxMana: [number, number];
  turn: number;
  winner: 0 | 1 | null;
  winReason: string | null;
  timeRemaining: number;
}

interface GameStoreActions {
  setGameState: (state: Partial<GameStoreState>) => void;
  updateBoard: (board: Board) => void;
  updateMeta: (meta: {
    currentPlayer?: 0 | 1;
    mana?: [number, number];
    maxMana?: [number, number];
    turn?: number;
    winner?: 0 | 1 | null;
    winReason?: string | null;
  }) => void;
  update: (fn: (current: GameStoreState) => Partial<GameStoreState>) => void;
  tick: () => void;
  reset: () => void;
}

const initialState: GameStoreState = {
  board: null,
  log: [],
  processed: 0,
  currentPlayer: 1,
  mana: [0, 0],
  maxMana: [1, 1],
  turn: 1,
  winner: null,
  winReason: null,
  timeRemaining: 60,
};

export const useGameStore = create<GameStoreState & GameStoreActions>((set) => ({
  ...initialState,
  setGameState: (state) => set((current) => ({ ...current, ...state })),
  updateBoard: (board) => set((current) => ({ ...current, board })),
  updateMeta: (meta) =>
    set((current) => ({
      ...current,
      currentPlayer: meta.currentPlayer ?? current.currentPlayer,
      mana: meta.mana ?? current.mana,
      maxMana: meta.maxMana ?? current.maxMana,
      turn: meta.turn ?? current.turn,
      winner: meta.winner ?? current.winner,
      winReason: meta.winReason ?? current.winReason,
    })),
  update: (fn) => set((current) => ({ ...current, ...fn(current) })),
  tick: () =>
    set((current) => ({
      ...current,
      timeRemaining: Math.max(0, current.timeRemaining - 1),
    })),
  reset: () => set(initialState),
}));
