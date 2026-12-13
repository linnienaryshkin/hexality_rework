import { Hex, fromPixel, key, equals } from "../engine/hex";
import { GameState } from "../engine/state";
import { getLegalActions, actionAt, act, swapPartners, LegalAction } from "../engine/game";
import type { PlayerAction } from "../engine/game";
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

/** Selection / hover changes. The game itself is untouched. */
export type OnInputChange = (inputState: InputState) => void;

/** The player issued an Action; the app runs it and animates the Actions it causes. */
export type OnAction = (action: PlayerAction, inputState: InputState) => void;

export interface InputHandlers {
  onInput: OnInputChange;
  onAction: OnAction;
  onPieceSelect?: () => void;
  /** While true (e.g. Actions are still animating) clicks are ignored. */
  isLocked?: () => boolean;
}

export function attachInput(
  svg: SVGSVGElement,
  getGameState: () => GameState,
  getInputState: () => InputState,
  handlers: InputHandlers
): void {
  svg.addEventListener("click", (e) => {
    const h = hexFromEvent(e, svg);
    if (!h || handlers.isLocked?.()) return;
    handleClick(h, getGameState(), getInputState(), handlers);
  });

  svg.addEventListener("mousemove", (e) => {
    const h = hexFromEvent(e, svg);
    const input = getInputState();
    const hoveredKey = h ? key(h) : null;
    const prevKey = input.hoveredHex ? key(input.hoveredHex) : null;
    if (hoveredKey !== prevKey) {
      handlers.onInput({ ...input, hoveredHex: h });
    }
  });

  svg.addEventListener("mouseleave", () => {
    const input = getInputState();
    if (input.hoveredHex !== null) {
      handlers.onInput({ ...input, hoveredHex: null });
    }
  });
}

function handleClick(h: Hex, game: GameState, input: InputState, handlers: InputHandlers): void {
  const { onInput, onAction, onPieceSelect } = handlers;
  if (game.meta.winner !== null) return;

  // Swap second-target flow
  if (input.swapFirstTarget) {
    const swapAction = input.legalActions.find(
      (m) => m.actionId === "swap" && equals(m.to, input.swapFirstTarget!)
    );
    if (swapAction) {
      const witchHex = swapAction.from;
      const firstTarget = input.swapFirstTarget;
      const secondPiece = game.board.pieces.get(key(h));
      if (secondPiece && swapPartners(game, witchHex, firstTarget).some((p) => equals(p, h))) {
        const action = act("swap", witchHex, firstTarget, h);
        onAction(action, {
          selected: null,
          legalActions: [],
          hoveredHex: h,
          swapFirstTarget: null,
        });
        return;
      }
    }
    onInput({ ...input, swapFirstTarget: null });
    return;
  }

  // If something is selected, check if click is a legal action
  if (input.selected) {
    const matchingAction = actionAt(input.legalActions, h);
    if (matchingAction) {
      // Swap action: first click stores the target, waits for second
      if (matchingAction.actionId === "swap") {
        onInput({ ...input, swapFirstTarget: h });
        return;
      }

      const action = act(matchingAction.actionId, matchingAction.from, matchingAction.to);
      onAction(action, {
        selected: null,
        legalActions: [],
        hoveredHex: h,
        swapFirstTarget: null,
      });
      return;
    }

    // Clicking the already-selected hex deselects
    if (equals(h, input.selected)) {
      onInput({ ...input, selected: null, legalActions: [], swapFirstTarget: null });
      return;
    }
  }

  // Try to select a friendly piece
  const piece = game.board.pieces.get(key(h));
  if (piece && piece.owner === game.meta.currentPlayer) {
    const legalActions = getLegalActions(game, h);
    playSelect();
    onPieceSelect?.();
    onInput({ selected: h, legalActions, hoveredHex: h, swapFirstTarget: null });
    return;
  }

  // Click on empty / enemy with nothing selected — deselect
  onInput({ ...input, selected: null, legalActions: [], swapFirstTarget: null });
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
