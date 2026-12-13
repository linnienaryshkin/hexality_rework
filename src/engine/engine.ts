import { gameEnd, read, write } from "./log";
import { MAX_QUEUE_ACTIONS } from "./rules";
import type { Action, PlayerAction } from "./log";
import type { GameState } from "./state";
import { ACTIONS } from "./actions";
import type { Outcome } from "./actions";

// --- Processing ---

export interface StepResult {
  state: GameState;
  /** Log offset of the Action that was processed. */
  offset: number;
  action: Action;
  skipped: boolean;
}

/** True while there are written but unprocessed Actions and the game has not ended (`gameEnd`). */
export function hasPending(s: GameState): boolean {
  return s.processed < s.log.length && !s.meta.ended;
}

/**
 * Processes the Action at the `processed` offset. A stale or invalid Action is skipped
 * (the cursor still advances). Follow-ups are written to the back of the log, so
 * processing is FIFO. Returns null when nothing is pending.
 * When an Action sets the winner, `gameEnd` is written and every Action before it is skipped,
 * so the log always finishes with `gameEnd`.
 */
export function step(s: GameState): StepResult | null {
  const action = read(s.log, s.processed);
  if (!action) return null;
  const run = ACTIONS[action.id].run as (s: GameState, a: Action) => Outcome | null;
  const over = s.meta.winner !== null && action.id !== "gameEnd";
  const outcome = over ? null : run(s, action);
  const base = outcome ? outcome.state : s;
  const { winner, winReason } = base.meta;
  const follow =
    s.meta.winner === null && winner !== null && winReason
      ? [gameEnd(winner, winReason)]
      : (outcome?.follow ?? []);
  const log = outcome ? write(base.log, ...follow) : base.log;
  return {
    state: { ...base, log, processed: s.processed + 1 },
    offset: s.processed,
    action,
    skipped: !outcome,
  };
}

/** Steps until nothing is pending, the game has ended, or MAX_QUEUE_ACTIONS were processed. */
export function drain(s: GameState): GameState {
  let state = s;
  for (let n = 0; n < MAX_QUEUE_ACTIONS && hasPending(state); n++) {
    state = step(state)!.state;
  }
  return state;
}

/** Writes Actions to the log and processes them. Used by setup and tests. */
export function enqueue(s: GameState, ...actions: Action[]): GameState {
  return drain({ ...s, log: write(s.log, ...actions) });
}

/**
 * Writes a player Action and processes it once (the part that validates and pays).
 * An invalid or stale input is still logged, but skipped: board and meta stay the same.
 * Returns null only if the game is over or earlier Actions are still pending.
 * The follow-ups stay pending; `drain` (or the UI, step by step) processes them.
 */
export function submit(s: GameState, action: PlayerAction): StepResult | null {
  if (!s.meta.started || s.meta.winner !== null || s.processed < s.log.length) return null;
  return step({ ...s, log: write(s.log, action) });
}

/** Rebuilds a state by re-running every log entry from `start`. */
export function replay(start: GameState, log: readonly Action[]): GameState {
  return drain({ ...start, log, processed: 0 });
}
