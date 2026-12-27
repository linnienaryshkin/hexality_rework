import { create } from "zustand";
import type { Hex, AimedId } from "@engine";

export interface ActionStoreState {
  selectedPieceId: string | null;
  selectedAction: AimedId | null;
  legalMoves: Set<string>; // "q,r" keys
  validTargets: Set<string>; // "q,r" keys
  hoveredHex: string | null;
}

interface ActionStoreActions {
  selectPiece: (pieceId: string | null) => void;
  selectAction: (actionId: AimedId | null) => void;
  setLegalMoves: (moves: Hex[]) => void;
  setValidTargets: (targets: Hex[]) => void;
  setHoveredHex: (hex: string | null) => void;
  clear: () => void;
}

const initialState: ActionStoreState = {
  selectedPieceId: null,
  selectedAction: null,
  legalMoves: new Set(),
  validTargets: new Set(),
  hoveredHex: null,
};

function hexToKey(hex: Hex): string {
  return `${hex.q},${hex.r}`;
}

export const useActionStore = create<ActionStoreState & ActionStoreActions>((set) => ({
  ...initialState,
  selectPiece: (pieceId) =>
    set({
      selectedPieceId: pieceId,
      selectedAction: null,
      validTargets: new Set(),
    }),
  selectAction: (actionId) => set({ selectedAction: actionId }),
  setLegalMoves: (moves) => set({ legalMoves: new Set(moves.map(hexToKey)) }),
  setValidTargets: (targets) => set({ validTargets: new Set(targets.map(hexToKey)) }),
  setHoveredHex: (hex) => set({ hoveredHex: hex }),
  clear: () => set(initialState),
}));
