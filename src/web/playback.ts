import { DEFAULT_CONFIG, EMPTY_BOARD, setup, write, writeAll } from "../engine/game";
import type { Board, GameConfig, LogAction, LogEntry } from "../engine/model";
import type { ActorId } from "../engine/model";

/** One visible change to play back: a processed `LogEntry` and the boards around it. */
export interface Frame {
  entry: LogEntry;
  before: Board;
  board: Board;
}

/**
 * Runs a player action through the engine and returns a frame per emitted `LogEntry`.
 */
export function framesFor(
  prev: Board,
  by: ActorId,
  action: LogAction,
  config: GameConfig = DEFAULT_CONFIG
): { board: Board; frames: Frame[]; accepted: boolean } {
  const res = write(prev, { by, action }, { config, now: Date.now(), rng: Math.random });
  if (!res) return { board: prev, frames: [], accepted: false };

  const frames: Frame[] = [];
  let cursor = prev;
  for (const entry of res.entries) {
    const next = applyDiffPreview(cursor, entry);
    frames.push({ entry, before: cursor, board: next });
    cursor = next;
  }
  return { board: res.board, frames, accepted: true };
}

export function framesSetup(config: GameConfig = DEFAULT_CONFIG): {
  board: Board;
  frames: Frame[];
} {
  const ctx = { config, now: Date.now(), rng: Math.random };
  const res = writeAll(EMPTY_BOARD, setup(ctx), ctx);
  const frames: Frame[] = [];
  let cursor = EMPTY_BOARD;
  for (const entry of res.entries) {
    const next = applyDiffPreview(cursor, entry);
    frames.push({ entry, before: cursor, board: next });
    cursor = next;
  }
  return { board: res.board, frames };
}

import { applyEntry as applyDiffPreview } from "../engine/fold";
