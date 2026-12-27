import { writable } from "svelte/store";
import { apiClient, APIError } from "../api/client";

export interface APIStoreState {
  connected: boolean;
  error: APIError | null;
  lastSync: number;
}

function createAPIStore() {
  const store = writable<APIStoreState>({
    connected: false,
    error: null,
    lastSync: Date.now(),
  });

  let unsubscribe: (() => void) | null = null;

  async function connect(gameId: string, initialOffset: number = 0) {
    apiClient.setGameId(gameId);

    store.update((state) => ({
      ...state,
      connected: true,
      error: null,
    }));

    try {
      unsubscribe = await apiClient.subscribeToLog(
        initialOffset,
        (entry) => {
          handleLogEntry(entry);
          store.update((state) => ({
            ...state,
            lastSync: Date.now(),
          }));
        },
        (err) => {
          store.update((state) => ({
            ...state,
            connected: false,
            error: err,
          }));
        }
      );
    } catch (err) {
      const error = err instanceof Error
        ? new APIError("CONNECT_ERROR", err.message, 500)
        : new APIError("CONNECT_ERROR", "Unknown error", 500);

      store.update((state) => ({
        ...state,
        connected: false,
        error,
      }));
    }
  }

  function handleLogEntry(entry: unknown) {
    // Parse log entry and update game store
    // This would integrate with the engine's log format
    console.log("Log entry:", entry);
  }

  async function postAction(action: unknown, currentOffset: number) {
    if (!action) return false;

    const result = await apiClient.postAction(
      action as any,
      currentOffset
    );

    if (result instanceof APIError) {
      store.update((state) => ({
        ...state,
        error: result,
      }));
      return false;
    }

    return true;
  }

  function disconnect() {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    store.update((state) => ({
      ...state,
      connected: false,
    }));
  }

  return {
    subscribe: store.subscribe,
    connect,
    disconnect,
    postAction,
  };
}

export const api = createAPIStore();
