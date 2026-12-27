/**
 * The HTTP contract: every endpoint with its method, path and schemas. Framework-free, so the
 * web client builds typed calls from it and the NestJS controllers (src/server) validate with
 * the same schemas (a `ZodValidationPipe` per route). Paths are relative to `/api/v1`.
 */
import { z } from "zod";
import { ClientActionZod } from "@engine";
import { CreateGame, Game, GameId, GamePage, GameSummary, InviteCode } from "./games";
import { InvitePreview, ListGamesQuery } from "./games";
import { LOG_EVENTS, LogQuery } from "./log";
import { AuthProvider, Me, UpdateMe } from "./users";

export const API_PREFIX = "/api/v1";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export interface Route {
  method: Method;
  path: string;
  params?: z.ZodType;
  query?: z.ZodType;
  headers?: z.ZodType;
  body?: z.ZodType;
  /** JSON response body; `null` for 204 / redirects. */
  response: z.ZodType | null;
  /** SSE routes: event name -> data schema. */
  events?: Record<string, z.ZodType>;
  /** False for routes reachable without a session. */
  auth: boolean;
}

const route = <R extends Route>(r: R): R => r;

const GameParams = z.object({ gameId: GameId });
const CodeParams = z.object({ code: InviteCode });

export const ROUTES = {
  // --- Auth (OAuth redirects; the session is an httpOnly cookie, so EventSource works) ---
  /** Redirects to the provider; it calls back to `authCallback`. */
  authStart: route({
    method: "GET",
    path: "/auth/:provider",
    params: z.object({ provider: AuthProvider }),
    query: z.object({ returnTo: z.string().startsWith("/").optional() }),
    response: null,
    auth: false,
  }),
  authCallback: route({
    method: "GET",
    path: "/auth/:provider/callback",
    params: z.object({ provider: AuthProvider }),
    query: z.object({ code: z.string(), state: z.string() }),
    response: null,
    auth: false,
  }),
  logout: route({ method: "POST", path: "/auth/logout", response: null, auth: true }),

  // --- Me ---
  me: route({ method: "GET", path: "/me", response: Me, auth: true }),
  updateMe: route({ method: "PATCH", path: "/me", body: UpdateMe, response: Me, auth: true }),

  // --- GAME ---
  listGames: route({
    method: "GET",
    path: "/games",
    query: ListGamesQuery,
    response: GamePage,
    auth: true,
  }),
  /** The creator gets a random actor; the other one waits for the invite. */
  createGame: route({
    method: "POST",
    path: "/games",
    body: CreateGame,
    response: GameSummary,
    auth: true,
  }),
  /** The GAME with its latest BOARD, without the LOG. */
  getGame: route({
    method: "GET",
    path: "/games/:gameId",
    params: GameParams,
    response: GameSummary,
    auth: true,
  }),
  /** Only before `gameStart`, by the creator. */
  deleteGame: route({
    method: "DELETE",
    path: "/games/:gameId",
    params: GameParams,
    response: null,
    auth: true,
  }),

  // --- LOG (see log.ts) ---
  /** SSE stream of entries (resumable by `Last-Event-ID`), or the whole `Game` as JSON. */
  log: route({
    method: "GET",
    path: "/games/:gameId/log",
    params: GameParams,
    query: LogQuery,
    headers: z.object({ "last-event-id": z.coerce.number().int().nonnegative().optional() }),
    response: Game,
    events: LOG_EVENTS,
    auth: true,
  }),
  /** Cast one action. 204 + `Log-Offset`; 409 stale_log; 422 illegal_action. */
  castAction: route({
    method: "POST",
    path: "/games/:gameId/log/action",
    params: GameParams,
    headers: z.object({ "if-match": z.coerce.number().int().nonnegative() }),
    body: ClientActionZod,
    response: null,
    auth: true,
  }),

  // --- Invites ---
  /** Public, so a link preview works before signing in. */
  getInvite: route({
    method: "GET",
    path: "/invites/:code",
    params: CodeParams,
    response: InvitePreview,
    auth: false,
  }),
  /** Takes the free actor; once every actor is taken the setup is written to the LOG. */
  acceptInvite: route({
    method: "POST",
    path: "/invites/:code/accept",
    params: CodeParams,
    response: GameSummary,
    auth: true,
  }),
} as const satisfies Record<string, Route>;

export type RouteName = keyof typeof ROUTES;
