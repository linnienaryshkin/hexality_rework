import {
  API_PREFIX,
  type Game,
  type GameSummary,
  type ClientAction,
  type CreateGame,
  type InvitePreview,
} from "@api";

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
    const res = await fetch(`${API_BASE}${API_PREFIX}/games/${this.gameId}`, {
      credentials: "include",
    });
    if (!res.ok) throw new APIError("FETCH_FAILED", res.statusText, res.status);
    return res.json();
  }

  async getFullGame(): Promise<Game> {
    if (!this.gameId) throw new Error("Game ID not set");
    const res = await fetch(`${API_BASE}${API_PREFIX}/games/${this.gameId}/log`, {
      credentials: "include",
      headers: { Accept: "application/json" },
    });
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
      `${API_BASE}${API_PREFIX}/games/${this.gameId}/log?from=${offset}`,
      { withCredentials: true }
    );

    eventSource.addEventListener("entry", (e) => {
      try {
        onMessage(JSON.parse(e.data));
      } catch (err) {
        onError(new APIError("PARSE_ERROR", String(err), 500));
      }
    });

    eventSource.addEventListener("error", () => {
      onError(new APIError("SSE_ERROR", "Connection lost", 500));
    });

    return () => eventSource.close();
  }

  async postAction(action: ClientAction, offset: number): Promise<{ offset: number } | APIError> {
    if (!this.gameId) throw new Error("Game ID not set");

    const res = await fetch(`${API_BASE}${API_PREFIX}/games/${this.gameId}/log/action`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "If-Match": String(offset),
      },
      credentials: "include",
      body: JSON.stringify(action),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return new APIError(data.code || "POST_FAILED", data.message || res.statusText, res.status);
    }

    return { offset: parseInt(res.headers.get("Log-Offset") || "0") };
  }

  async createGame(config?: CreateGame): Promise<GameSummary> {
    const res = await fetch(`${API_BASE}${API_PREFIX}/games`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(config || { config: {} }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new APIError(data.code || "CREATE_FAILED", data.message || res.statusText, res.status);
    }

    return res.json();
  }

  async getInvitePreview(code: string): Promise<InvitePreview> {
    const res = await fetch(`${API_BASE}${API_PREFIX}/invites/${code}`, {
      credentials: "include",
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new APIError(
        data.code || "INVITE_FETCH_FAILED",
        data.message || res.statusText,
        res.status
      );
    }

    return res.json();
  }

  async acceptInvite(code: string): Promise<GameSummary> {
    const res = await fetch(`${API_BASE}${API_PREFIX}/invites/${code}/accept`, {
      method: "POST",
      credentials: "include",
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new APIError(
        data.code || "ACCEPT_INVITE_FAILED",
        data.message || res.statusText,
        res.status
      );
    }

    return res.json();
  }

  async getMe() {
    const res = await fetch(`${API_BASE}${API_PREFIX}/me`, {
      credentials: "include",
    });

    if (!res.ok) {
      throw new APIError("GET_ME_FAILED", res.statusText, res.status);
    }

    return res.json();
  }
}

export const apiClient = new APIClient();
