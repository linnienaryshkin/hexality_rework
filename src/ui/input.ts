import { Hex, fromPixel, key, equals } from "../engine/hex";
import { GameState } from "../engine/state";
import { getLegalMoves, LegalMove, applyAction } from "../engine/game";
import type { Action } from "../engine/game";
import { playSelect } from "./sound";

export interface InputState {
  selected: Hex | null;
  legalMoves: LegalMove[];
  hoveredHex: Hex | null;
}

export function createInputState(): InputState {
  return { selected: null, legalMoves: [], hoveredHex: null };
}

// gameChanged=true means engine state mutated (energy may have changed); false = input/hover only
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

  // If something is selected, check if click is a legal action
  if (input.selected) {
    const matchingMove = input.legalMoves.find((m) => equals(m.to, h));
    if (matchingMove) {
      const action: Action = {
        kind: matchingMove.kind,
        from: matchingMove.from,
        to: matchingMove.to,
      };
      const newGame = applyAction(game, action);
      onChange(newGame, { selected: null, legalMoves: [], hoveredHex: h }, true, action);
      return;
    }

    // Clicking the already-selected hex deselects
    if (equals(h, input.selected)) {
      onChange(game, { ...input, selected: null, legalMoves: [] }, false);
      return;
    }
  }

  // Try to select a friendly piece
  const piece = game.board.get(key(h));
  if (piece && piece.owner === game.currentPlayer) {
    const legalMoves = getLegalMoves(game, h);
    playSelect();
    onPieceSelect?.();
    onChange(game, { selected: h, legalMoves, hoveredHex: h }, false);
    return;
  }

  // Click on empty / enemy with nothing selected — deselect
  onChange(game, { ...input, selected: null, legalMoves: [] }, false);
}

function hexFromEvent(e: MouseEvent, svg: SVGSVGElement): Hex | null {
  const rect = svg.getBoundingClientRect();
  const viewBox = svg.viewBox.baseVal;
  if (!viewBox) return null;

  const scaleX = viewBox.width / rect.width;
  const scaleY = viewBox.height / rect.height;
  const vx = (e.clientX - rect.left) * scaleX + viewBox.x;
  const vy = (e.clientY - rect.top) * scaleY + viewBox.y;

  // Recover the board offset from viewBox — we need to subtract the padding
  // The padding is HEX_SIZE * 1.5 = 54, but we compute it from the SVG itself
  // by using a data attribute set by board.ts
  const ox = Number(svg.dataset["ox"] ?? 0);
  const oy = Number(svg.dataset["oy"] ?? 0);

  return fromPixel(vx - ox, vy - oy, 36);
}
