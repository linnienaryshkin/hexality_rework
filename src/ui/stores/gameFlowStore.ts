import { create } from "zustand";
import { GameSummary } from "@api";

type GameFlowState = "lobby" | "loading" | "in-game" | "game-over" | "error";

export interface GameFlowStoreState {
  state: GameFlowState;
  gameId: string | null;
  gameSummary: GameSummary | null;
  error: string | null;
}

interface GameFlowStoreActions {
  goToLobby: () => void;
  startLoading: (gameId: string) => void;
  enterGame: (gameSummary: GameSummary) => void;
  gameEnded: () => void;
  setError: (error: string | null) => void;
  reset: () => void;
}

const initialState: GameFlowStoreState = {
  state: "lobby",
  gameId: null,
  gameSummary: null,
  error: null,
};

export const useGameFlowStore = create<GameFlowStoreState & GameFlowStoreActions>((set) => ({
  ...initialState,

  goToLobby: () =>
    set({
      state: "lobby",
      gameId: null,
      gameSummary: null,
      error: null,
    }),

  startLoading: (gameId: string) =>
    set({
      state: "loading",
      gameId,
      error: null,
    }),

  enterGame: (gameSummary: GameSummary) =>
    set({
      state: "in-game",
      gameId: gameSummary.id,
      gameSummary,
      error: null,
    }),

  gameEnded: () =>
    set((state) => ({
      state: "game-over",
      gameSummary: state.gameSummary,
    })),

  setError: (error: string | null) =>
    set({
      error,
      state: error ? "lobby" : undefined,
    }),

  reset: () => set(initialState),
}));
