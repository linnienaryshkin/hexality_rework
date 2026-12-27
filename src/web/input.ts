import { equals, fromPixel, key } from "../engine/hex";
import type { Hex } from "../engine/hex";
import {
  DEFAULT_CONFIG,
  act,
  actionAt,
  getLegalActions,
  pieceAt,
  swapPartners,
} from "../engine/game";
import type { LegalAction } from "../engine/game";
import type { Board, GameConfig, LogAction } from "../engine/model";
import { playSelect } from "./sound";

export interface InputState {
  selected: Hex | null;
  legalActions: LegalAction[];
  hoveredHex: Hex | null;
  swapFirstTarget: Hex | null;
}

export function createInputState(): InputState {
  return { selected: null, legalActions: [], hoveredHex: null, swapFirstTarget: null };
}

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

export type OnInputChange = (inputState: InputState) => void;
export type OnAction = (action: LogAction, inputState: InputState) => void;

export interface InputHandlers {
  onInput: OnInputChange;
  onAction: OnAction;
  onPieceSelect?: () => void;
  isLocked?: () => boolean;
}

export function attachInput(
  svg: SVGSVGElement,
  getBoard: () => Board,
  getInputState: () => InputState,
  handlers: InputHandlers,
  config: GameConfig = DEFAULT_CONFIG
): void {
  svg.addEventListener("click", (e) => {
    const h = hexFromEvent(e, svg);
    if (!h || handlers.isLocked?.()) return;
    handleClick(h, getBoard(), config, getInputState(), handlers);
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

function handleClick(
  h: Hex,
  board: Board,
  config: GameConfig,
  input: InputState,
  handlers: InputHandlers
): void {
  const { onInput, onAction, onPieceSelect } = handlers;
  if (board.phase !== "playing" || board.winner !== null) return;

  if (input.swapFirstTarget) {
    const swapAction = input.legalActions.find(
      (m) => m.actionId === "swap" && equals(m.to, input.swapFirstTarget!)
    );
    if (swapAction) {
      const witchHex = swapAction.from;
      const firstTarget = input.swapFirstTarget;
      const secondPiece = pieceAt(board, h);
      if (secondPiece && swapPartners(board, witchHex, firstTarget).some((p) => equals(p, h))) {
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

  if (input.selected) {
    const matchingAction = actionAt(input.legalActions, h);
    if (matchingAction) {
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

    if (equals(h, input.selected)) {
      onInput({ ...input, selected: null, legalActions: [], swapFirstTarget: null });
      return;
    }
  }

  const piece = pieceAt(board, h);
  if (piece && piece.owner === board.actorTurn) {
    const legalActions = getLegalActions(board, h, config);
    playSelect();
    onPieceSelect?.();
    onInput({ selected: h, legalActions, hoveredHex: h, swapFirstTarget: null });
    return;
  }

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
