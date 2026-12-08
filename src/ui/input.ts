import { Hex, fromPixel, key, equals } from "../engine/hex";
import { GameState } from "../engine/state";
import { getLegalActions, actionAt, LegalAction, applyAction } from "../engine/game";
import type { Action } from "../engine/game";
import { playSelect } from "./sound";

export interface InputState {
  selected: Hex | null;
  /** At most one action per target hex (first in the piece's action list). */
  legalActions: LegalAction[];
  hoveredHex: Hex | null;
  swapFirstTarget: Hex | null;
}

export function createInputState(): InputState {
  return { selected: null, legalActions: [], hoveredHex: null, swapFirstTarget: null };
}

/**
 * The action that a click would trigger right now, for hover feedback.
 * During the swap second-target step, this is the pending swap itself.
 */
export function previewAction(input: {
  selected: Hex | null;
  legalActions: LegalAction[];
  hoveredHex: Hex | null;
  swapFirstTarget?: Hex | null;
}): LegalAction | null {
  if (!input.selected) return null;
  if (input.swapFirstTarget) return actionAt(input.legalActions, input.swapFirstTarget);
  if (!input.hoveredHex) return null;
  return actionAt(input.legalActions, input.hoveredHex);
}

export type OnStateChange = (
  gameState: GameState,
  inputState: InputState,
  gameChanged?: boolean,
  action?: Action
) => void;

export function attachInput(
  svg: SVGSVGElement,
  getGameState: () => GameState,
  getInputState: () => InputState,
  onChange: OnStateChange,
  onPieceSelect?: () => void
): void {
  svg.addEventListener("click", (e) => {
    const h = hexFromEvent(e, svg);
    if (!h) return;
    handleClick(h, getGameState(), getInputState(), onChange, onPieceSelect);
  });

  svg.addEventListener("mousemove", (e) => {
    const h = hexFromEvent(e, svg);
    const input = getInputState();
    const hoveredKey = h ? key(h) : null;
    const prevKey = input.hoveredHex ? key(input.hoveredHex) : null;
    if (hoveredKey !== prevKey) {
      onChange(getGameState(), { ...input, hoveredHex: h }, false);
    }
  });

  svg.addEventListener("mouseleave", () => {
    const input = getInputState();
    if (input.hoveredHex !== null) {
      onChange(getGameState(), { ...input, hoveredHex: null }, false);
    }
  });
}

function handleClick(
  h: Hex,
  game: GameState,
  input: InputState,
  onChange: OnStateChange,
  onPieceSelect?: () => void
): void {
  if (game.winner !== null) return;

  // Swap second-target flow
  if (input.swapFirstTarget) {
    const swapAction = input.legalActions.find(
      (m) => m.actionId === "swap" && equals(m.to, input.swapFirstTarget!)
    );
    if (swapAction) {
      const witchHex = swapAction.from;
      const firstTarget = input.swapFirstTarget;
      const secondPiece = game.board.get(key(h));
      if (secondPiece && !equals(h, firstTarget) && !equals(h, witchHex)) {
        const action: Action = {
          kind: "named",
          from: witchHex,
          to: firstTarget,
          actionId: "swap",
          to2: h,
        };
        const newGame = applyAction(game, action);
        onChange(
          newGame,
          { selected: null, legalActions: [], hoveredHex: h, swapFirstTarget: null },
          true,
          action
        );
        return;
      }
    }
    onChange(game, { ...input, swapFirstTarget: null }, false);
    return;
  }

  // If something is selected, check if click is a legal action
  if (input.selected) {
    const matchingAction = actionAt(input.legalActions, h);
    if (matchingAction) {
      // Swap action: first click stores the target, waits for second
      if (matchingAction.actionId === "swap") {
        onChange(game, { ...input, swapFirstTarget: h }, false);
        return;
      }

      const action: Action = {
        kind: matchingAction.kind,
        from: matchingAction.from,
        to: matchingAction.to,
        actionId: matchingAction.actionId,
      };
      const newGame = applyAction(game, action);
      onChange(
        newGame,
        { selected: null, legalActions: [], hoveredHex: h, swapFirstTarget: null },
        true,
        action
      );
      return;
    }

    // Clicking the already-selected hex deselects
    if (equals(h, input.selected)) {
      onChange(game, { ...input, selected: null, legalActions: [], swapFirstTarget: null }, false);
      return;
    }
  }

  // Try to select a friendly piece
  const piece = game.board.get(key(h));
  if (piece && piece.owner === game.currentPlayer) {
    const legalActions = getLegalActions(game, h);
    playSelect();
    onPieceSelect?.();
    onChange(game, { selected: h, legalActions, hoveredHex: h, swapFirstTarget: null }, false);
    return;
  }

  // Click on empty / enemy with nothing selected — deselect
  onChange(game, { ...input, selected: null, legalActions: [], swapFirstTarget: null }, false);
}

function hexFromEvent(e: MouseEvent, svg: SVGSVGElement): Hex | null {
  const rect = svg.getBoundingClientRect();
  const viewBox = svg.viewBox.baseVal;
  if (!viewBox) return null;

  const scaleX = viewBox.width / rect.width;
  const scaleY = viewBox.height / rect.height;
  const vx = (e.clientX - rect.left) * scaleX + viewBox.x;
  const vy = (e.clientY - rect.top) * scaleY + viewBox.y;

  const ox = Number(svg.dataset["ox"] ?? 0);
  const oy = Number(svg.dataset["oy"] ?? 0);

  return fromPixel(vx - ox, vy - oy, 36);
}
