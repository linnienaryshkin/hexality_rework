import { useEffect, useState } from "react";
import { useAPIStore } from "../stores/apiStore";

export interface GameInitState {
  gameId: string | null;
  loading: boolean;
  error: Error | null;
}

export function useGameInit(): GameInitState {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const connect = useAPIStore((state) => state.connect);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("gameId");

    if (!id) {
      setGameId(null);
      setError(null);
      return;
    }

    setGameId(id);
    setLoading(true);
    setError(null);

    // Connect to the game
    connect(id)
      .then(() => {
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err : new Error(String(err)));
        setLoading(false);
      });
  }, [connect]);

  return {
    gameId,
    loading,
    error,
  };
}
