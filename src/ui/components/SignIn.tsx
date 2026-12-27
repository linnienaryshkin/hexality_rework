import { useState, useEffect } from "react";
import { useGameFlowStore } from "../stores/gameFlowStore";
import "./SignIn.css";

export interface CurrentUser {
  id: string;
  displayName: string;
  avatarUrl: string | null;
}

export function SignIn({ onSignIn }: { onSignIn: (user: CurrentUser) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const { setError: setFlowError } = useGameFlowStore();

  // Check if already signed in
  useEffect(() => {
    const checkUser = async () => {
      try {
        const res = await fetch("http://localhost:3000/api/v1/me", {
          credentials: "include",
        });
        if (res.ok) {
          const user = await res.json();
          setCurrentUser(user);
          onSignIn(user);
        }
      } catch {
        // Not signed in
      }
    };
    checkUser();
  }, [onSignIn]);

  const handleGuestLogin = async () => {
    if (!playerName.trim()) {
      setError("Please enter a name");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `http://localhost:3000/api/v1/me/guest-login?name=${encodeURIComponent(playerName)}`,
        { method: "POST", credentials: "include" }
      );
      if (!res.ok) throw new Error("Guest login failed");
      const user = await res.json();
      onSignIn(user);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to login";
      setError(message);
      setFlowError(message);
    } finally {
      setLoading(false);
    }
  };

  if (currentUser) {
    return null; // Already signed in
  }

  return (
    <div className="signin-screen">
      <div className="signin-container">
        <h1>Hexality</h1>
        <p>A turn-based hex-board strategy game</p>

        <div className="signin-buttons">
          <div className="guest-section">
            <input
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter your name"
              className="guest-input"
              disabled={loading}
              maxLength={32}
              onKeyPress={(e) => e.key === "Enter" && handleGuestLogin()}
            />
            <button
              onClick={handleGuestLogin}
              className="btn btn-secondary"
              disabled={loading || !playerName.trim()}
            >
              {loading ? "Logging in..." : "Play as Guest"}
            </button>
          </div>
        </div>

        {error && <div className="error-message">{error}</div>}
      </div>
    </div>
  );
}
