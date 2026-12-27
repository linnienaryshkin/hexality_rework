import { useEffect, useState } from "react";
import { useAPIStore } from "../stores/apiStore";
import { useGameFlowStore } from "../stores/gameFlowStore";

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
  const { startLoading, setError: setFlowError } = useGameFlowStore();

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
    startLoading(id);

    // Connect to the game
    connect(id)
      .then(() => {
        setLoading(false);
      })
      .catch((err) => {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        setFlowError(error.message);
        setLoading(false);
      });
  }, [connect, startLoading, setFlowError]);

  return {
    gameId,
    loading,
    error,
  };
}
