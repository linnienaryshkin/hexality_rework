import { useEffect, useState } from "react";
import { useGameActions } from "./hooks/useGame";
import { ManaBar } from "./components/ManaBar";
import { Timer } from "./components/Timer";
import { Board } from "./components/Board";
import { ActionLog } from "./components/ActionLog";
import { GameOver } from "./components/GameOver";
import "./App.css";

export function App() {
  const [_isLoading, _setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { reset } = useGameActions();

  useEffect(() => {
    console.log("App mounted");
    // Initialize game state if needed
  }, []);

  if (false) {
    return (
      <div className="app">
        <div className="loading">
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app">
        <div className="error">
          <p>Error: {error}</p>
          <button
            onClick={() => {
              setError(null);
              reset();
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <div className="mainContainer">
        <div className="sidebarLeft">
          <ManaBar player={0} />
          <ActionLog />
        </div>
        <div className="boardContainer">
          <Board />
        </div>
        <div className="sidebarRight">
          <ManaBar player={1} />
          <Timer />
        </div>
      </div>
      <GameOver />
    </div>
  );
}
