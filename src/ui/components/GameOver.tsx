import { useEffect } from "react";
import { useGameStore } from "../stores/gameStore";
import { useGameFlowStore } from "../stores/gameFlowStore";
import { useAPIStore } from "../stores/apiStore";
import "./GameOver.css";

export function GameOver() {
  const winner = useGameStore((state) => state.winner);
  const winReason = useGameStore((state) => state.winReason);
  const { gameEnded, goToLobby } = useGameFlowStore();
  const { disconnect } = useAPIStore();

  // Transition to game-over state when winner is determined
  useEffect(() => {
    if (winner !== null) {
      gameEnded();
    }
  }, [winner, gameEnded]);

  if (winner === null) return null;

  const handleNewGame = () => {
    disconnect();
    goToLobby();
    window.history.pushState({}, "", "/");
  };

  return (
    <div className="gameOverOverlay">
      <div className="gameOverModal">
        <h1>Game Over</h1>
        <p className="winner">Player {winner + 1} Wins!</p>
        {winReason && <p className="reason">{winReason}</p>}
        <button onClick={handleNewGame} className="newGameButton">
          New Game
        </button>
      </div>
    </div>
  );
}
