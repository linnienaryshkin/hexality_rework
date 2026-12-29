import type { Board } from "@engine";
import { calculateHexPosition, type HexLayout, formatHexKey, parseHexKey } from "./board";
import {
  createHexElement,
  createHighlightElement,
  getHexColor,
  createPieceElement,
  createManaPickupElement,
} from "./hexagon";
import { isManaPickup } from "./pieces";

export interface RenderState {
  selectedHex?: string; // "q,r"
  selectedPiece?: string; // piece ID
  legalMoves?: Set<string>; // set of "q,r" keys
  validTargets?: Set<string>; // set of "q,r" keys
  hoveredHex?: string; // "q,r"
}

export function createBoardSvg(
  board: Board,
  layout: HexLayout,
  state: RenderState = {}
): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "game-board");
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");

  // Calculate viewBox to fit all hexes
  const viewBoxWidth = 1800;
  const viewBoxHeight = 1600;
  svg.setAttribute("viewBox", `0 0 ${viewBoxWidth} ${viewBoxHeight}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

  // Background
  const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  bg.setAttribute("width", String(viewBoxWidth));
  bg.setAttribute("height", String(viewBoxHeight));
  bg.setAttribute("fill", "#1a1a1a");
  svg.appendChild(bg);

  // Create layers
  const hexLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  hexLayer.setAttribute("class", "hex-layer");
  svg.appendChild(hexLayer);

  const highlightLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  highlightLayer.setAttribute("class", "highlight-layer");
  svg.appendChild(highlightLayer);

  const pieceLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  pieceLayer.setAttribute("class", "piece-layer");
  svg.appendChild(pieceLayer);

  // Render hexes
  const renderedHexes = new Set<string>();
  for (const [hexKey, cell] of Object.entries(board.hexes)) {
    const { q, r } = parseHexKey(hexKey) || { q: 0, r: 0 };
    const pos = calculateHexPosition(q, r, layout);

    // Render hex
    const hexColor = getHexColor(cell.type);
    const hexElement = createHexElement(pos.x, pos.y, q, r, {
      size: layout.size,
      fill: hexColor,
    });
    hexElement.setAttribute("data-hex-key", hexKey);
    hexLayer.appendChild(hexElement);
    renderedHexes.add(hexKey);

    // Render highlights
    if (state.legalMoves?.has(hexKey)) {
      const highlight = createHighlightElement(pos.x, pos.y, "legal", layout.size);
      highlight.setAttribute("data-hex-key", hexKey);
      highlightLayer.appendChild(highlight);
    }

    if (state.validTargets?.has(hexKey)) {
      const highlight = createHighlightElement(pos.x, pos.y, "target", layout.size);
      highlight.setAttribute("data-hex-key", hexKey);
      highlightLayer.appendChild(highlight);
    }

    if (state.hoveredHex === hexKey) {
      const highlight = createHighlightElement(pos.x, pos.y, "hover", layout.size);
      highlight.setAttribute("data-hex-key", hexKey);
      highlightLayer.appendChild(highlight);
    }
  }

  // Render pieces
  const sortedPieces = Object.values(board.pieces).sort((a, b) => {
    // Sort by: mana pickups last, then by ID for consistency
    if (isManaPickup(a) && !isManaPickup(b)) return 1;
    if (!isManaPickup(a) && isManaPickup(b)) return -1;
    return a.id.localeCompare(b.id);
  });

  for (const piece of sortedPieces) {
    const { q, r } = piece.hex;
    const hexKey = formatHexKey(q, r);
    const pos = calculateHexPosition(q, r, layout);

    if (isManaPickup(piece)) {
      const manaElement = createManaPickupElement(pos.x, pos.y, layout.size);
      manaElement.setAttribute("data-piece-id", piece.id);
      manaElement.setAttribute("data-hex-key", hexKey);
      pieceLayer.appendChild(manaElement);
    } else {
      const pieceElement = createPieceElement(
        pos.x,
        pos.y,
        piece.id,
        piece.type,
        piece.owner,
        layout.size
      );
      pieceElement.setAttribute("data-hex-key", hexKey);

      if (state.selectedPiece === piece.id) {
        pieceElement.setAttribute("class", "piece selected");
      }

      pieceLayer.appendChild(pieceElement);
    }
  }

  // Add selection indicator if selected hex
  if (state.selectedHex && state.selectedHex in board.hexes) {
    const { q, r } = parseHexKey(state.selectedHex) || { q: 0, r: 0 };
    const pos = calculateHexPosition(q, r, layout);
    const selection = createHighlightElement(pos.x, pos.y, "selection", layout.size);
    selection.setAttribute("data-hex-key", state.selectedHex);
    highlightLayer.appendChild(selection);
  }

  return svg;
}

export function updateBoardSvg(
  svg: SVGSVGElement,
  board: Board,
  layout: HexLayout,
  state: RenderState = {}
): void {
  // Clear existing SVG and recreate
  while (svg.firstChild) {
    svg.removeChild(svg.firstChild);
  }

  const newSvg = createBoardSvg(board, layout, state);
  svg.replaceWith(newSvg);
}

export function getHexFromElement(element: Element): string | null {
  const hexKey = element.getAttribute("data-hex-key");
  return hexKey;
}

export function getPieceFromElement(element: Element): string | null {
  const pieceId = element.getAttribute("data-piece-id");
  return pieceId;
}
