/** The one error body every endpoint returns on failure. */
import { z } from "zod";

export const ErrorCode = z.enum([
  /** 400: the body, params or query do not match the schema (`issues` lists why). */
  "invalid_request",
  /** 401: no or expired session. */
  "unauthenticated",
  /** 403: signed in, but not a player of this game. */
  "forbidden",
  /** 404 */
  "not_found",
  /** 409: `If-Match` is behind the LOG; read the new entries and retry. */
  "stale_log",
  /** 422: the action is not legal on the BOARD (turn, mana, target). Nothing is logged. */
  "illegal_action",
  /** 409: the game is not accepting this (an actor is not taken yet, already ended, ...). */
  "wrong_phase",
  /** 409: the invite was accepted by someone else or cancelled. */
  "invite_unavailable",
  /** 429 */
  "rate_limited",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ApiError = z.object({
  code: ErrorCode,
  message: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type ApiError = z.infer<typeof ApiError>;

export const ERROR_STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  stale_log: 409,
  wrong_phase: 409,
  invite_unavailable: 409,
  illegal_action: 422,
  rate_limited: 429,
};
