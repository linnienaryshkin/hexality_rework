import { useEffect, useRef } from "react";
import { useGameStore } from "../stores/gameStore";
import "./Board.css";

export function Board() {
  const svgRef = useRef<SVGSVGElement>(null);
  const board = useGameStore((state) => state.board);

  useEffect(() => {
    if (!svgRef.current || !board) return;

    // TODO: Render board with pieces
    // This will integrate with src/ui/rendering/board.ts
  }, [board]);

  return (
    <svg ref={svgRef} className="boardSvg" viewBox="0 0 800 600">
      <defs>
        <pattern id="hexPattern" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
          <circle cx="20" cy="20" r="2" fill="#444" />
        </pattern>
      </defs>
      <rect width="800" height="600" fill="url(#hexPattern)" opacity="0.1" />
      {/* Board hexes will be rendered here */}
      <text x="400" y="300" textAnchor="middle" fill="#d2b48c">
        Board (not yet rendered)
      </text>
    </svg>
  );
}
