import { create } from "zustand";
import type { UIState } from "../types/ui";

interface UIStoreActions {
  selectPiece: (pieceId: string | null) => void;
  setHoverHex: (hex: string | null) => void;
  showGameOverModal: (winner: 0 | 1, reason: string) => void;
  hideGameOverModal: () => void;
  reset: () => void;
}

const initialState: UIState = {
  selectedPieceId: null,
  hoverHex: null,
  showGameOver: false,
  gameOverReason: null,
  winner: null,
};

export const useUIStore = create<UIState & UIStoreActions>((set) => ({
  ...initialState,
  selectPiece: (pieceId) =>
    set((state) => ({
      ...state,
      selectedPieceId: pieceId,
      hoverHex: null,
    })),
  setHoverHex: (hex) =>
    set((state) => ({
      ...state,
      hoverHex: hex,
    })),
  showGameOverModal: (winner, reason) =>
    set({
      showGameOver: true,
      winner,
      gameOverReason: reason,
    }),
  hideGameOverModal: () =>
    set({
      showGameOver: false,
      winner: null,
      gameOverReason: null,
    }),
  reset: () => set(initialState),
}));
