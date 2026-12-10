import { step, submitAction } from "../engine/game";
import type { Action, PlayerAction } from "../engine/game";
import type { Board, GameState } from "../engine/state";

/** One visible change to play back: a processed Action, the board around it and the state after it. */
export interface Frame {
  action: Action;
  before: Board;
  board: Board;
  state: GameState;
}

/**
 * Plays `input` through the engine one log entry at a time and collects a frame per Action
 * that changed the board. Skipped Actions and board-neutral ones (end turn) get no frame.
 * The engine keeps no history, so this is the only way to see the steps in between.
 */
export function framesFor(
  prev: GameState,
  input: PlayerAction
): { state: GameState; frames: Frame[] } {
  const frames: Frame[] = [];
  let state = submitAction(prev, input);
  if (state === prev) return { state, frames };
  let board = prev.board;
  // The first Action (the input) was already processed by submitAction
  const first = state.log[prev.log.length];
  if (state.board !== board)
    frames.push({ action: first, before: board, board: state.board, state });
  board = state.board;
  for (let r = step(state); r; r = step(state)) {
    state = r.state;
    if (r.skipped || state.board === board) continue;
    frames.push({ action: r.action, before: board, board: state.board, state });
    board = state.board;
    if (state.meta.winner !== null) break;
  }
  return { state, frames };
}
