import { writable, derived, type Readable } from "svelte/store";
import type { Board } from "@engine";

export interface GameStore {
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

function createGameStore() {
  const store = writable<GameStore>({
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
  });

  return {
    subscribe: store.subscribe,
    setGameState: (state: Partial<GameStore>) => {
      store.update((current) => ({ ...current, ...state }));
    },
    updateBoard: (board: Board) => {
      store.update((current) => ({ ...current, board }));
    },
    updateMeta: (meta: {
      currentPlayer?: 0 | 1;
      mana?: [number, number];
      maxMana?: [number, number];
      turn?: number;
      winner?: 0 | 1 | null;
      winReason?: string | null;
    }) => {
      store.update((current) => ({
        ...current,
        currentPlayer: meta.currentPlayer ?? current.currentPlayer,
        mana: meta.mana ?? current.mana,
        maxMana: meta.maxMana ?? current.maxMana,
        turn: meta.turn ?? current.turn,
        winner: meta.winner ?? current.winner,
        winReason: meta.winReason ?? current.winReason,
      }));
    },
    tick: () => {
      store.update((current) => ({
        ...current,
        timeRemaining: Math.max(0, current.timeRemaining - 1),
      }));
    },
    reset: () => {
      store.set({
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
      });
    },
  };
}

export const game = createGameStore();

export const isGameOver: Readable<boolean> = derived(
  game,
  ($game) => $game.winner !== null
);

export const myMana: Readable<number> = derived(
  game,
  ($game) => $game.mana[0]
);

export const opponentMana: Readable<number> = derived(
  game,
  ($game) => $game.mana[1]
);
