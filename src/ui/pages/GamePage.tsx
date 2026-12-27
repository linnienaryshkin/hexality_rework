import { useGameFlowStore } from "../stores/gameFlowStore";
import { useGameInit } from "../hooks/useGameInit";
import { GameLoadingScreen } from "../components/GameLoadingScreen";
import { App } from "../App";
import { GameOver } from "../components/GameOver";
import { ErrorScreen } from "../components/ErrorScreen";

export function GamePage() {
  const flowState = useGameFlowStore((state) => state.state);
  useGameInit(); // Initialize game if URL has gameId or invite

  switch (flowState) {
    case "loading":
      return <GameLoadingScreen />;

    case "in-game":
      return <App />;

    case "game-over":
      return <GameOver />;

    case "error":
      return <ErrorScreen />;

    default:
      return <GameLoadingScreen />;
  }
}
