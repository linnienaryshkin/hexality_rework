import { MAX_QUEUE_ACTIONS, read, write } from "./log";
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

/** True while there are written but unprocessed Actions and the game is not over. */
export function hasPending(s: GameState): boolean {
  return s.processed < s.log.length && s.meta.winner === null;
}

/**
 * Processes the Action at the `processed` offset. A stale or invalid Action is skipped
 * (the cursor still advances). Follow-ups are written to the back of the log, so
 * processing is FIFO. Returns null when nothing is pending.
 */
export function step(s: GameState): StepResult | null {
  const action = read(s.log, s.processed);
  if (!action) return null;
  const run = ACTIONS[action.id].run as (s: GameState, a: Action) => Outcome | null;
  const outcome = run(s, action);
  const base = outcome ? outcome.state : s;
  const log = outcome ? write(base.log, ...outcome.follow) : base.log;
  return {
    state: { ...base, log, processed: s.processed + 1 },
    offset: s.processed,
    action,
    skipped: !outcome,
  };
}

/** Steps until nothing is pending, a winner is set, or MAX_QUEUE_ACTIONS were processed. */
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
 * Returns null if it was invalid or stale: the state is then untouched.
 * The follow-ups stay pending; `drain` (or the UI, step by step) processes them.
 */
export function submit(s: GameState, action: PlayerAction): GameState | null {
  if (s.meta.winner !== null || s.processed < s.log.length) return null;
  const result = step({ ...s, log: write(s.log, action) });
  return result && !result.skipped ? result.state : null;
}

/** Rebuilds a state by re-running every log entry from `start`. */
export function replay(start: GameState, log: readonly Action[]): GameState {
  return drain({ ...start, log, processed: 0 });
}
