/**
 * The LOG of a GAME over HTTP.
 *
 * `GET /games/:gameId/log` with `Accept: text/event-stream` (SSE):
 * - sends every entry from `Last-Event-ID + 1` (or `?from`, or 0) as an `entry` event, then
 *   stays open and sends new ones as they are written. The SSE `id` is the entry's `offset`.
 * - sends `game` when the GAME changes outside the LOG (an actor's user taken or replaced).
 * - with `Accept: application/json`, answers once with the whole `Game` instead.
 *
 * `POST /games/:gameId/log/action` casts one `ClientAction` as the caller's actor:
 * - header `If-Match: <offset>`: the LOG length the client acted on. If the LOG has moved on,
 *   `409 stale_log` and nothing is written.
 * - `422 illegal_action`: not your turn, no mana, bad target... nothing is written.
 * - `204` on success, header `Log-Offset` = the LOG length after the action and its follow-ups.
 *   The entries themselves arrive on the stream, like everyone else's.
 */
import { z } from "zod";
import { LogEntryZod } from "@engine";
import { GameSummary } from "./games";

export const LogQuery = z.object({
  from: z.coerce.number().int().nonnegative().default(0),
});
export type LogQuery = z.input<typeof LogQuery>;

/** SSE event name -> data schema. */
export const LOG_EVENTS = {
  entry: LogEntryZod,
  game: GameSummary,
} as const;
export type LogEvent = {
  [K in keyof typeof LOG_EVENTS]: { type: K; data: z.infer<(typeof LOG_EVENTS)[K]> };
}[keyof typeof LOG_EVENTS];

export const IF_MATCH_HEADER = "If-Match";
export const LOG_OFFSET_HEADER = "Log-Offset";

/** Sent as SSE comments (`: ping`) every this many ms so proxies keep the stream open. */
export const SSE_HEARTBEAT_MS = 25 * 1000;
