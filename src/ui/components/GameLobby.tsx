import { useState, useEffect } from "react";
import { apiClient } from "../api/client";
import { useGameFlowStore } from "../stores/gameFlowStore";
import "./GameLobby.css";

export function GameLobby() {
  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");
  const [loading, setLoading] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const { startLoading, enterGame, setError: setFlowError } = useGameFlowStore();

  // Check for invite code in URL on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite");
    if (code) {
      handleJoinViaUrl(code);
    }
  }, []);

  const handleCreateGame = async () => {
    setLoading(true);
    setError(null);

    try {
      const gameSummary = await apiClient.createGame({ config: {} });
      enterGame(gameSummary);

      // Show invite link to creator
      if (gameSummary.inviteCode) {
        const link = `${window.location.origin}?invite=${gameSummary.inviteCode}`;
        setInviteLink(link);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create game";
      setError(message);
      setFlowError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinGame = async () => {
    if (!inviteCode.trim()) {
      setError("Please enter an invite code");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const gameSummary = await apiClient.acceptInvite(inviteCode.trim());
      enterGame(gameSummary);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to join game";
      setError(message);
      setFlowError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinViaUrl = async (code: string) => {
    setLoading(true);
    setError(null);
    startLoading(code); // temp gameId for flow

    try {
      const gameSummary = await apiClient.acceptInvite(code);
      // Update URL and transition to game
      const newUrl = `${window.location.origin}?gameId=${gameSummary.id}`;
      window.history.replaceState({ gameId: gameSummary.id }, "", newUrl);
      enterGame(gameSummary);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to join game";
      setError(message);
      setFlowError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="game-lobby">
      {mode === "choose" && (
        <div className="lobby-choose">
          <h1>Hexality</h1>
          <p>A turn-based hex-board strategy game</p>

          <div className="lobby-buttons">
            <button
              onClick={() => {
                setMode("create");
                setError(null);
              }}
              className="btn btn-primary"
              disabled={loading}
            >
              Create Game
            </button>
            <button
              onClick={() => {
                setMode("join");
                setError(null);
              }}
              className="btn btn-secondary"
              disabled={loading}
            >
              Join Game
            </button>
          </div>

          {error && <div className="error-message">{error}</div>}
        </div>
      )}

      {mode === "create" && (
        <div className="lobby-create">
          <h2>Create a New Game</h2>

          {inviteLink ? (
            <div className="invite-section">
              <p>Game created! Share this link with your opponent:</p>
              <input type="text" readOnly value={inviteLink} className="invite-link" />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(inviteLink);
                }}
                className="btn btn-secondary"
              >
                Copy Link
              </button>
              <p className="waiting-text">Waiting for opponent to join...</p>
            </div>
          ) : (
            <>
              <p>Customize your game settings or start with defaults.</p>
              <button onClick={handleCreateGame} className="btn btn-primary" disabled={loading}>
                {loading ? "Creating..." : "Start Game"}
              </button>
            </>
          )}

          <button
            onClick={() => {
              setMode("choose");
              setInviteLink(null);
              setError(null);
            }}
            className="btn btn-link"
            disabled={loading}
          >
            Back
          </button>

          {error && <div className="error-message">{error}</div>}
        </div>
      )}

      {mode === "join" && (
        <div className="lobby-join">
          <h2>Join a Game</h2>
          <p>Enter the invite code from your opponent:</p>

          <input
            type="text"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            placeholder="e.g. ABC123"
            className="invite-input"
            disabled={loading}
            maxLength={6}
          />

          <button
            onClick={handleJoinGame}
            className="btn btn-primary"
            disabled={loading || !inviteCode.trim()}
          >
            {loading ? "Joining..." : "Join Game"}
          </button>

          <button
            onClick={() => {
              setMode("choose");
              setInviteCode("");
              setError(null);
            }}
            className="btn btn-link"
            disabled={loading}
          >
            Back
          </button>

          {error && <div className="error-message">{error}</div>}
        </div>
      )}
    </div>
  );
}
