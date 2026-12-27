import { useGameFlowStore } from "../stores/gameFlowStore";
import "./ErrorScreen.css";

export function ErrorScreen() {
  const { error, goToLobby } = useGameFlowStore();

  return (
    <div className="error-screen">
      <div className="error-container">
        <h1>⚠️ Connection Error</h1>
        <p className="error-message">{error || "An unexpected error occurred"}</p>
        <div className="error-actions">
          <button onClick={goToLobby} className="btn btn-primary">
            Back to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
