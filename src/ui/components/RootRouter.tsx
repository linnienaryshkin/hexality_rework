import { useEffect } from "react";
import { useGameFlowStore } from "../stores/gameFlowStore";
import { useGameInit } from "../hooks/useGameInit";
import { GameLobby } from "./GameLobby";
import { GameLoadingScreen } from "./GameLoadingScreen";
import { App } from "../App";
import { GameOver } from "./GameOver";
import { ErrorScreen } from "./ErrorScreen";
import "../App.css";

export function RootRouter() {
  const flowState = useGameFlowStore((state) => state.state);
  useGameInit(); // Initialize game if URL has gameId

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Optional: disconnect on unmount
    };
  }, []);

  switch (flowState) {
    case "lobby":
      return <GameLobby />;

    case "loading":
      return <GameLoadingScreen />;

    case "in-game":
      return <App />;

    case "game-over":
      return <GameOver />;

    case "error":
      return <ErrorScreen />;

    default:
      return <GameLobby />;
  }
}
