import { useCallback, useRef } from "react";
import { useGameStore } from "../stores/gameStore";
import { useActionStore } from "../stores/actionStore";
import { useAPIStore } from "../stores/apiStore";
import { pixelToHex, type HexLayout } from "../rendering/board";
import { getLegalActions, type Hex, type GameConfig, DEFAULT_CONFIG } from "@engine";
import type { AimedId } from "@engine";

export interface UseInputHandlerProps {
  layout: HexLayout;
  svgRef: React.RefObject<SVGSVGElement>;
}

export interface UseInputHandlerState {
  selectedPieceId: string | null;
  selectedAction: AimedId | null;
  legalMoves: Hex[];
  validTargets: Hex[];
  hoveredHex: Hex | null;
  isSubmitting: boolean;
}

function eventToHex(event: React.MouseEvent<SVGSVGElement>, svg: SVGSVGElement, layout: HexLayout) {
  if (event.target instanceof Element) {
    const hexElement = event.target.closest("[data-hex-key]");
    const key = hexElement?.getAttribute("data-hex-key");
    if (key) {
      const [q, r] = key.split(",").map(Number);
      return { q, r, x: 0, y: 0 };
    }
  }

  const matrix = svg.getScreenCTM();
  if (!matrix) return null;

  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const local = point.matrixTransform(matrix.inverse());
  return pixelToHex(local.x, local.y, layout);
}

export function useInputHandler(
  { layout, svgRef }: UseInputHandlerProps,
  onActionComplete?: () => void
): UseInputHandlerState & {
  handleSvgClick: (e: React.MouseEvent<SVGSVGElement>) => void;
  handleSvgMouseMove: (e: React.MouseEvent<SVGSVGElement>) => void;
  handleKeyDown: (e: React.KeyboardEvent) => void;
} {
  const board = useGameStore((state) => state.board);
  const currentPlayer = useGameStore((state) => state.currentPlayer);
  const offset = useAPIStore((state) => state.offset);

  const selectedPieceId = useActionStore((state) => state.selectedPieceId);
  const selectedAction = useActionStore((state) => state.selectedAction);
  const legalMoves = Array.from(useActionStore((state) => state.legalMoves));
  const validTargets = Array.from(useActionStore((state) => state.validTargets));
  const hoveredHex = useActionStore((state) => state.hoveredHex);

  const isSubmittingRef = useRef(false);

  // Helper to convert hex key back to Hex object
  const keyToHex = (key: string): Hex => {
    const [q, r] = key.split(",").map(Number);
    return { q, r };
  };

  // Handle piece selection
  const selectPiece = useCallback(
    (pieceId: string | null) => {
      if (!board || currentPlayer === null) return;

      useActionStore.getState().selectPiece(pieceId);

      if (pieceId) {
        // Find the piece on the board
        const piece = board.pieces[pieceId];
        if (!piece) return;

        // Get legal moves for this piece from the hex where it is
        const hex = piece.hex;
        const config: GameConfig = DEFAULT_CONFIG;
        const legalActions = getLegalActions(board, hex, config);

        // Extract walk targets (all hexes reachable by walk)
        const moves: Hex[] = [];
        for (const action of legalActions) {
          if (action.actionId === "walk") {
            moves.push(action.to);
          }
        }

        useActionStore.getState().setLegalMoves(moves);
        useActionStore.getState().selectAction(null);
        useActionStore.getState().setValidTargets([]);
      } else {
        useActionStore.getState().setLegalMoves([]);
        useActionStore.getState().setValidTargets([]);
      }
    },
    [board, currentPlayer]
  );

  // Handle action selection (currently unused but kept for future use)
  // const selectAction = useCallback(
  //   (actionId: AimedId | null) => {
  //     if (!board || !selectedPieceId || currentPlayer === null) return;

  //     useActionStore.getState().selectAction(actionId);

  //     if (actionId) {
  //       // Find the piece
  //       const piece = board.pieces[selectedPieceId];
  //       if (!piece) return;

  //       const hex = piece.hex;

  //       // Get targets for this action
  //       const targets = targetsOf(board, hex, actionId);
  //       useActionStore.getState().setValidTargets(targets);
  //     }
  //   },
  //   [board, selectedPieceId, currentPlayer]
  // );

  // Handle target selection and action submission
  const submitAction = useCallback(
    async (actionId: AimedId, targetHex: Hex) => {
      if (!board || !selectedPieceId || currentPlayer === null || isSubmittingRef.current) {
        return;
      }

      isSubmittingRef.current = true;

      try {
        const piece = board.pieces[selectedPieceId];
        if (!piece) return;

        const fromHex = piece.hex;

        // Create the action payload
        const action = {
          id: actionId,
          from: fromHex,
          to: targetHex,
        };

        // Submit via API
        const success = await useAPIStore.getState().postAction(action, offset);

        if (success) {
          // Clear selection
          useActionStore.getState().clear();
          onActionComplete?.();
        }
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [board, selectedPieceId, currentPlayer, offset, onActionComplete]
  );

  // Handle SVG click
  const handleSvgClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current || !board) return;

      const hexPos = eventToHex(e, svgRef.current, layout);
      if (!hexPos) return;

      const clickedHex: Hex = { q: hexPos.q, r: hexPos.r };

      const isLegalMove = legalMoves.includes(`${clickedHex.q},${clickedHex.r}`);
      if (selectedPieceId && isLegalMove) {
        void submitAction("walk", clickedHex);
        return;
      }

      // If we have a selected action and valid targets, try to submit
      if (selectedAction && validTargets.length > 0) {
        const isValidTarget = validTargets.some((t) => {
          const target = keyToHex(t);
          return target.q === clickedHex.q && target.r === clickedHex.r;
        });

        if (isValidTarget) {
          submitAction(selectedAction, clickedHex);
          return;
        }
      }

      // Otherwise, try to select a piece at this hex
      const pieceAtHex = Object.values(board.pieces).find((p) => {
        const { q, r } = p.hex;
        return q === clickedHex.q && r === clickedHex.r;
      });

      if (pieceAtHex) {
        selectPiece(pieceAtHex.id);
      } else {
        // Clear selection
        selectPiece(null);
      }
    },
    [board, legalMoves, selectedAction, validTargets, layout, submitAction, selectPiece, svgRef]
  );

  // Handle SVG mouse move for hover
  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current) return;

      const hexPos = eventToHex(e, svgRef.current, layout);
      if (!hexPos) {
        if (useActionStore.getState().hoveredHex !== null) {
          useActionStore.getState().setHoveredHex(null);
        }
        return;
      }

      const key = `${hexPos.q},${hexPos.r}`;
      if (useActionStore.getState().hoveredHex !== key) {
        useActionStore.getState().setHoveredHex(key);
      }
    },
    [layout, svgRef]
  );

  // Handle keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent | KeyboardEvent) => {
      if ("key" in e && e.key === "Escape") {
        selectPiece(null);
      }
    },
    [selectPiece]
  );

  // Convert hex key strings back to Hex objects for return value
  const legalMovesHex = legalMoves.map(keyToHex);
  const validTargetsHex = validTargets.map(keyToHex);
  const hoveredHexObj = hoveredHex ? keyToHex(hoveredHex) : null;

  return {
    selectedPieceId,
    selectedAction,
    legalMoves: legalMovesHex,
    validTargets: validTargetsHex,
    hoveredHex: hoveredHexObj,
    isSubmitting: isSubmittingRef.current,
    handleSvgClick,
    handleSvgMouseMove,
    handleKeyDown,
  };
}
