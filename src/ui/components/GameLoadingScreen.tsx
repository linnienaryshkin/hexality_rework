import { useState, useEffect } from "react";
import { useGameFlowStore } from "../stores/gameFlowStore";
import "./GameLoadingScreen.css";

export function GameLoadingScreen() {
  const { gameId, error, setError } = useGameFlowStore();
  const [retryCount, setRetryCount] = useState(0);
  const [timeoutMessage, setTimeoutMessage] = useState("");

  useEffect(() => {
    // Show timeout message after 10 seconds
    const timer = setTimeout(() => {
      setTimeoutMessage("Connection is taking longer than expected...");
    }, 10000);

    return () => clearTimeout(timer);
  }, []);

  const handleRetry = () => {
    setRetryCount((prev) => prev + 1);
    setTimeoutMessage("");
    setError(null);
    // Note: actual retry handled by useGameInit hook
  };

  const handleBackToLobby = () => {
    setError(null);
    useGameFlowStore.getState().goToLobby();
  };

  return (
    <div className="game-loading-screen">
      <div className="loading-container">
        <div className="spinner" />
        <h2>Connecting to game...</h2>
        {gameId && <p className="game-id">Game ID: {gameId}</p>}

        {timeoutMessage && (
          <>
            <p className="timeout-message">{timeoutMessage}</p>
            <button onClick={handleRetry} className="btn btn-primary">
              Retry Connection
            </button>
          </>
        )}

        {error && (
          <div className="error-box">
            <p className="error-text">{error}</p>
            <button onClick={handleRetry} className="btn btn-primary">
              Try Again
            </button>
            <button onClick={handleBackToLobby} className="btn btn-link">
              Back to Lobby
            </button>
          </div>
        )}

        {retryCount > 0 && !error && <p className="retry-count">Attempt {retryCount}</p>}
      </div>
    </div>
  );
}
