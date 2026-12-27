import type { Board } from "@engine";

export interface UIState {
  selectedPieceId: string | null;
  hoverHex: string | null;
  showGameOver: boolean;
  gameOverReason: string | null;
  winner: 0 | 1 | null;
}

export interface SelectionState {
  pieceId: string | null;
  legalTargets: Set<string>;
  isValidTarget: (hex: string) => boolean;
}

export interface HoverState {
  hex: string | null;
  previewCost: number | null;
  actionType: string | null;
}

export interface GameDisplay {
  board: Board;
  currentPlayer: 0 | 1;
  mana: [number, number];
  maxMana: [number, number];
  turn: number;
  isGameOver: boolean;
  winner: 0 | 1 | null;
  winReason: string | null;
}
