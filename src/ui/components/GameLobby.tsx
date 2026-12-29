import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { CurrentUser } from "./SignIn";
import { apiClient } from "../api/client";
import { useGameFlowStore } from "../stores/gameFlowStore";
import "./GameLobby.css";

export function GameLobby({ user }: { user: CurrentUser }) {
  const [mode, setMode] = useState<"choose" | "create" | "join">("choose");
  const [loading, setLoading] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [gameConfig, setGameConfig] = useState({
    startMana: 1,
    maxMana: 6,
    turnMs: 86400000,
  });
  const [players, setPlayers] = useState<{ "1": "self" | "invite"; "2": "self" | "invite" }>({
    "1": "self",
    "2": "self",
  });

  const { setError: setFlowError } = useGameFlowStore();
  const navigate = useNavigate();

  const handleJoinViaUrl = async (code: string) => {
    setLoading(true);
    setError(null);
    try {
      const gameSummary = await apiClient.acceptInvite(code);
      navigate(`/game?gameId=${gameSummary.id}`, { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to join game";
      setError(message);
      setFlowError(message);
    } finally {
      setLoading(false);
    }
  };

  // Check for invite code on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite");
    if (code) {
      handleJoinViaUrl(code);
    }
  }, [navigate, setFlowError]);

  const handleCreateGame = async () => {
    setLoading(true);
    setError(null);

    try {
      const gameSummary = await apiClient.createGame({ config: gameConfig, players });
      navigate(`/game?gameId=${gameSummary.id}`);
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
      navigate(`/game?gameId=${gameSummary.id}`);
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
          <div className="user-header">
            {user.avatarUrl && (
              <img src={user.avatarUrl} alt={user.displayName} className="avatar" />
            )}
            <div>
              <h3>{user.displayName}</h3>
            </div>
          </div>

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
          <p>Configure game settings:</p>

          {!inviteLink ? (
            <div className="config-section">
              {(["1", "2"] as const).map((actor) => (
                <div className="config-row" key={actor}>
                  <label htmlFor={`player-${actor}`}>Player {actor}:</label>
                  <select
                    id={`player-${actor}`}
                    value={players[actor]}
                    onChange={(e) =>
                      setPlayers({ ...players, [actor]: e.target.value as "self" | "invite" })
                    }
                    disabled={loading}
                  >
                    <option value="self">Me (local play)</option>
                    <option value="invite">Invite another player</option>
                  </select>
                </div>
              ))}
              <div className="config-row">
                <label>Starting Mana:</label>
                <input
                  type="number"
                  min="1"
                  max="6"
                  value={gameConfig.startMana}
                  onChange={(e) =>
                    setGameConfig({ ...gameConfig, startMana: parseInt(e.target.value) })
                  }
                  disabled={loading}
                  className="config-input"
                />
              </div>
              <div className="config-row">
                <label>Max Mana:</label>
                <input
                  type="number"
                  min="1"
                  max="6"
                  value={gameConfig.maxMana}
                  onChange={(e) =>
                    setGameConfig({ ...gameConfig, maxMana: parseInt(e.target.value) })
                  }
                  disabled={loading}
                  className="config-input"
                />
              </div>
              <div className="config-row">
                <label>Turn Time (seconds):</label>
                <input
                  type="number"
                  min="30"
                  step="30"
                  value={gameConfig.turnMs / 1000}
                  onChange={(e) =>
                    setGameConfig({ ...gameConfig, turnMs: parseInt(e.target.value) * 1000 })
                  }
                  disabled={loading}
                  className="config-input"
                />
              </div>
            </div>
          ) : null}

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
