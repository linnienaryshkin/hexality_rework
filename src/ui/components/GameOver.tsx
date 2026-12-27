import { useGameStore } from "../stores/gameStore";
import "./GameOver.css";

export function GameOver() {
  const winner = useGameStore((state) => state.winner);
  const winReason = useGameStore((state) => state.winReason);
  const reset = useGameStore((state) => state.reset);

  if (winner === null) return null;

  return (
    <div className="gameOverOverlay">
      <div className="gameOverModal">
        <h1>Game Over</h1>
        <p className="winner">Player {winner + 1} Wins!</p>
        {winReason && <p className="reason">{winReason}</p>}
        <button onClick={() => reset()} className="newGameButton">
          New Game
        </button>
      </div>
    </div>
  );
}
