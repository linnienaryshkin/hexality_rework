import { useEffect, useRef } from "react";
import { useGameStore } from "../stores/gameStore";
import { createBoardSvg, type RenderState } from "../rendering/renderer";
import { type HexLayout } from "../rendering/board";
import "./Board.css";

export function Board() {
  const containerRef = useRef<HTMLDivElement>(null);
  const board = useGameStore((state) => state.board);

  const layout: HexLayout = {
    size: 30,
    originX: 500,
    originY: 500,
  };

  const renderState: RenderState = {};

  useEffect(() => {
    if (!containerRef.current || !board) return;

    // Clear previous SVG
    while (containerRef.current.firstChild) {
      containerRef.current.removeChild(containerRef.current.firstChild);
    }

    // Create and render new SVG
    const svg = createBoardSvg(board, layout, renderState);
    containerRef.current.appendChild(svg);
  }, [board]);

  return (
    <div ref={containerRef} className="board-container">
      {/* SVG will be rendered here */}
    </div>
  );
}
