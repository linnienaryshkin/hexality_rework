import { useGameStore } from "./stores/gameStore";
import { useGameFlowStore } from "./stores/gameFlowStore";
import { ManaBar } from "./components/ManaBar";
import { Timer } from "./components/Timer";
import { Board } from "./components/Board";
import { ActionLog } from "./components/ActionLog";
import { GameOver } from "./components/GameOver";
import "./App.css";

export function App() {
  const phase = useGameStore((state) => state.board?.phase);
  const gameSummary = useGameFlowStore((state) => state.gameSummary);

  if (phase === "setup" && gameSummary?.inviteCode) {
    return (
      <div className="app">
        <div style={setupWaitingStyle}>
          <h2>Waiting for opponent...</h2>
          <p>
            Invite code: <strong>{gameSummary.inviteCode}</strong>
          </p>
          <p>Share this link:</p>
          <p style={{ fontFamily: "monospace", wordBreak: "break-all" }}>
            {`${window.location.origin}?invite=${gameSummary.inviteCode}`}
          </p>
          <button
            onClick={() =>
              navigator.clipboard.writeText(
                `${window.location.origin}?invite=${gameSummary.inviteCode}`
              )
            }
            style={{
              padding: "0.75rem 1.5rem",
              background: "#667eea",
              color: "white",
              border: "none",
              borderRadius: "8px",
              cursor: "pointer",
              marginTop: "1rem",
            }}
          >
            Copy Link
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

const setupWaitingStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: "100vh",
  background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
  textAlign: "center",
  color: "white",
  flexDirection: "column",
  gap: "1.5rem",
  padding: "2rem",
};
