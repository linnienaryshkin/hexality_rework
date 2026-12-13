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
 * that changed the board, plus `gameEnd`. Skipped Actions and board-neutral ones (end turn) get no frame.
 * The engine keeps no history, so this is the only way to see the steps in between.
 */
export function framesFor(
  prev: GameState,
  input: PlayerAction
): { state: GameState; frames: Frame[]; accepted: boolean } {
  const frames: Frame[] = [];
  const submitted = submitAction(prev, input);
  if (!submitted) return { state: prev, frames, accepted: false };
  let state = submitted.state;
  let board = prev.board;
  // The input is logged even when rejected, but a skipped one changes and animates nothing
  if (submitted.skipped) return { state, frames, accepted: false };
  const first = submitted.action;
  if (state.board !== board)
    frames.push({ action: first, before: board, board: state.board, state });
  board = state.board;
  for (let r = step(state); r; r = step(state)) {
    state = r.state;
    if (r.skipped || (state.board === board && r.action.id !== "gameEnd")) continue;
    frames.push({ action: r.action, before: board, board: state.board, state });
    board = state.board;
  }
  return { state, frames, accepted: true };
}

/** Frames for the Actions already written to the log but not yet processed (the army setup). */
export function framesPending(prev: GameState): { state: GameState; frames: Frame[] } {
  const frames: Frame[] = [];
  let state = prev;
  let board = prev.board;
  for (let r = step(state); r; r = step(state)) {
    state = r.state;
    if (
      r.skipped ||
      (state.board === board && r.action.id !== "gameStart" && r.action.id !== "gameEnd")
    )
      continue;
    frames.push({ action: r.action, before: board, board: state.board, state });
    board = state.board;
  }
  return { state, frames };
}
