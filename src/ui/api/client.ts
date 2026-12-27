import type { GameSummary, ClientAction } from "@api";

const API_BASE = "http://localhost:3000";

export class APIError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, APIError.prototype);
  }
}

export class APIClient {
  private gameId: string | null = null;

  setGameId(id: string) {
    this.gameId = id;
  }

  async getGame(): Promise<GameSummary> {
    if (!this.gameId) throw new Error("Game ID not set");
    const res = await fetch(`${API_BASE}/games/${this.gameId}`);
    if (!res.ok) throw new APIError("FETCH_FAILED", res.statusText, res.status);
    return res.json();
  }

  async subscribeToLog(
    offset: number = 0,
    onMessage: (entry: unknown) => void,
    onError: (err: APIError) => void
  ): Promise<() => void> {
    if (!this.gameId) throw new Error("Game ID not set");

    const eventSource = new EventSource(
      `${API_BASE}/games/${this.gameId}/log?offset=${offset}`
    );

    eventSource.addEventListener("message", (e) => {
      try {
        onMessage(JSON.parse(e.data));
      } catch (err) {
        onError(
          new APIError("PARSE_ERROR", String(err), 500)
        );
      }
    });

    eventSource.addEventListener("error", () => {
      onError(
        new APIError("SSE_ERROR", "Connection lost", 500)
      );
    });

    return () => eventSource.close();
  }

  async postAction(
    action: ClientAction,
    offset: number
  ): Promise<{ offset: number } | APIError> {
    if (!this.gameId) throw new Error("Game ID not set");

    const res = await fetch(
      `${API_BASE}/games/${this.gameId}/log/action`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "If-Match": String(offset),
        },
        body: JSON.stringify(action),
      }
    );

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return new APIError(
        data.code || "POST_FAILED",
        data.message || res.statusText,
        res.status
      );
    }

    return { offset: parseInt(res.headers.get("Log-Offset") || "0") };
  }
}

export const apiClient = new APIClient();
