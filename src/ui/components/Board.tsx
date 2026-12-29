import { useEffect, useRef } from "react";
import { useGameStore } from "../stores/gameStore";
import { useGameFlowStore } from "../stores/gameFlowStore";
import { useActionStore } from "../stores/actionStore";
import { createBoardSvg, type RenderState } from "../rendering/renderer";
import { calculateHexPosition, type HexLayout } from "../rendering/board";
import { useInputHandler } from "../hooks/useInputHandler";
import "./Board.css";

export function Board() {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const liveBoard = useGameStore((state) => state.board);
  const summaryBoard = useGameFlowStore((state) => state.gameSummary?.board ?? null);
  const board = liveBoard ?? summaryBoard;
  const selectedPieceId = useActionStore((state) => state.selectedPieceId);
  const hoveredHex = useActionStore((state) => state.hoveredHex);

  const layout: HexLayout = {
    size: 100,
    originX: 900,
    originY: 800,
  };

  const renderState: RenderState = {};

  const { handleSvgClick, handleSvgMouseMove, handleKeyDown, legalMoves, validTargets } =
    useInputHandler({ layout, svgRef: svgRef as React.RefObject<SVGSVGElement> }, () => {
      // Clear action store after action completes
      useActionStore.getState().clear();
    });

  useEffect(() => {
    if (!containerRef.current || !board) return;

    // Clear previous SVG
    while (containerRef.current.firstChild) {
      containerRef.current.removeChild(containerRef.current.firstChild);
    }

    // Create and render new SVG
    const svg = createBoardSvg(board, layout, renderState) as unknown as SVGSVGElement;
    if ("classList" in svg) {
      svg.classList.add("game-board");
    }

    const handleClickWrapper = (e: Event) => {
      const mouseEvent = e as unknown as React.MouseEvent<SVGSVGElement>;
      handleSvgClick(mouseEvent);
    };
    const handleMoveWrapper = (e: Event) => {
      const mouseEvent = e as unknown as React.MouseEvent<SVGSVGElement>;
      handleSvgMouseMove(mouseEvent);
    };
    svg.addEventListener("click", handleClickWrapper);
    svg.addEventListener("mousemove", handleMoveWrapper);
    svgRef.current = svg;

    // Add overlays for selection and targets
    if (selectedPieceId && board.pieces[selectedPieceId]) {
      const piece = board.pieces[selectedPieceId];
      const { q, r } = piece.hex;
      const pos = calculateHexPosition(q, r, layout);

      // Add glow around selected piece
      const glowCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      glowCircle.setAttribute("cx", pos.x.toString());
      glowCircle.setAttribute("cy", pos.y.toString());
      glowCircle.setAttribute("r", (layout.size * 1.1).toString());
      glowCircle.setAttribute("fill", "none");
      glowCircle.setAttribute("stroke", "#ffdd00");
      glowCircle.setAttribute("stroke-width", "2");
      glowCircle.setAttribute("class", "highlight highlight-selection");
      svg.appendChild(glowCircle);
    }

    // Add highlights for legal moves
    for (const hex of legalMoves) {
      const pos = calculateHexPosition(hex.q, hex.r, layout);
      const moveHex = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      moveHex.setAttribute("cx", pos.x.toString());
      moveHex.setAttribute("cy", pos.y.toString());
      moveHex.setAttribute("r", (layout.size * 0.6).toString());
      moveHex.setAttribute("fill", "rgba(100, 200, 255, 0.3)");
      moveHex.setAttribute("class", "highlight");
      svg.appendChild(moveHex);
    }

    // Add highlights for valid targets
    for (const hex of validTargets) {
      const pos = calculateHexPosition(hex.q, hex.r, layout);
      const targetHex = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      targetHex.setAttribute("cx", pos.x.toString());
      targetHex.setAttribute("cy", pos.y.toString());
      targetHex.setAttribute("r", (layout.size * 0.7).toString());
      targetHex.setAttribute("fill", "none");
      targetHex.setAttribute("stroke", "#ff6b6b");
      targetHex.setAttribute("stroke-width", "3");
      targetHex.setAttribute("class", "highlight");
      svg.appendChild(targetHex);
    }

    // Add hover indicator
    if (hoveredHex) {
      const [q, r] = hoveredHex.split(",").map(Number);
      const pos = calculateHexPosition(q, r, layout);
      const hoverHex = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      hoverHex.setAttribute("cx", pos.x.toString());
      hoverHex.setAttribute("cy", pos.y.toString());
      hoverHex.setAttribute("r", (layout.size * 0.8).toString());
      hoverHex.setAttribute("fill", "none");
      hoverHex.setAttribute("stroke", "#ffffff");
      hoverHex.setAttribute("stroke-width", "1");
      hoverHex.setAttribute("opacity", "0.5");
      hoverHex.setAttribute("class", "highlight");
      svg.appendChild(hoverHex);
    }

    containerRef.current.appendChild(svg);

    // Handle keyboard events
    const handleKeyEvent = (e: KeyboardEvent) => {
      handleKeyDown(e as unknown as React.KeyboardEvent);
    };
    window.addEventListener("keydown", handleKeyEvent);

    return () => {
      window.removeEventListener("keydown", handleKeyEvent);
      svg.removeEventListener("click", handleClickWrapper);
      svg.removeEventListener("mousemove", handleMoveWrapper);
    };
  }, [
    board,
    selectedPieceId,
    legalMoves,
    validTargets,
    hoveredHex,
    handleSvgClick,
    handleSvgMouseMove,
    handleKeyDown,
    layout,
  ]);

  return (
    <div ref={containerRef} className="board-container">
      {/* SVG will be rendered here */}
    </div>
  );
}
