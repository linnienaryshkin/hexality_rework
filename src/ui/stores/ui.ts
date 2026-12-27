import { writable } from "svelte/store";
import type { UIState } from "../types/ui";

function createUIStore() {
  const store = writable<UIState>({
    selectedPieceId: null,
    hoverHex: null,
    showGameOver: false,
    gameOverReason: null,
    winner: null,
  });

  return {
    subscribe: store.subscribe,
    selectPiece: (pieceId: string | null) => {
      store.update((state) => ({
        ...state,
        selectedPieceId: pieceId,
        hoverHex: null,
      }));
    },
    setHoverHex: (hex: string | null) => {
      store.update((state) => ({
        ...state,
        hoverHex: hex,
      }));
    },
    showGameOverModal: (winner: 0 | 1, reason: string) => {
      store.update((state) => ({
        ...state,
        showGameOver: true,
        winner,
        gameOverReason: reason,
      }));
    },
    hideGameOverModal: () => {
      store.update((state) => ({
        ...state,
        showGameOver: false,
        winner: null,
        gameOverReason: null,
      }));
    },
    reset: () => {
      store.set({
        selectedPieceId: null,
        hoverHex: null,
        showGameOver: false,
        gameOverReason: null,
        winner: null,
      });
    },
  };
}

export const ui = createUIStore();
