import { ACTIONS } from "./actions";
import type { Context, Outcome } from "./actions";
import { applyEntry, diffBoards } from "./fold";
import { GAME_ACTOR } from "./model";
import type { ActorId, Board, LogAction, LogEntry, Write } from "./model";
import { MAX_QUEUE_ACTIONS } from "./rules";

export type { Context } from "./actions";

export interface WriteResult {
  board: Board;
  entries: LogEntry[];
}

function runAction(board: Board, item: Write, ctx: Context): Outcome | null {
  const run = ACTIONS[item.action.id].run as (
    b: Board,
    by: ActorId,
    a: LogAction,
    c: Context
  ) => Outcome | null;
  return run(board, item.by, item.action, ctx);
}

/**
 * Validates and applies `item` plus all FIFO follow-ups it triggers (capped at
 * `MAX_QUEUE_ACTIONS`). Returns `null` if the root action is illegal — nothing is logged.
 */
export function write(board: Board, item: Write, ctx: Context): WriteResult | null {
  const rootOutcome = runAction(board, item, ctx);
  if (!rootOutcome) return null;

  const entries: LogEntry[] = [];
  const rootEntry: LogEntry = {
    offset: board.offset,
    at: ctx.now,
    by: item.by,
    action: item.action,
    diff: diffBoards(board, rootOutcome.board),
  };
  let current = applyEntry(board, rootEntry);
  entries.push(rootEntry);

  const queue: Write[] = rootOutcome.follow.map((action) => ({ by: GAME_ACTOR, action }));

  while (queue.length > 0 && entries.length < MAX_QUEUE_ACTIONS && current.phase !== "ended") {
    const next = queue.shift()!;
    const outcome = runAction(current, next, ctx);
    if (!outcome) {
      const skippedEntry: LogEntry = {
        offset: current.offset,
        at: ctx.now,
        by: next.by,
        action: next.action,
        diff: [],
      };
      current = applyEntry(current, skippedEntry);
      entries.push(skippedEntry);
      continue;
    }

    const entry: LogEntry = {
      offset: current.offset,
      at: ctx.now,
      by: next.by,
      action: next.action,
      diff: diffBoards(current, outcome.board),
    };
    current = applyEntry(current, entry);
    entries.push(entry);

    if (outcome.follow.length > 0) {
      const end = outcome.follow.find((a) => a.id === "gameEnd");
      if (end) {
        queue.unshift({ by: GAME_ACTOR, action: end });
      } else {
        for (const action of outcome.follow) {
          queue.push({ by: GAME_ACTOR, action });
        }
      }
    }
  }

  return { board: current, entries };
}

/** Runs a batch of `Write` items sequentially (e.g. `setup(ctx)`). */
export function writeAll(board: Board, items: readonly Write[], ctx: Context): WriteResult {
  let current = board;
  const entries: LogEntry[] = [];
  for (const item of items) {
    const res = write(current, item, ctx);
    if (!res) continue;
    current = res.board;
    entries.push(...res.entries);
  }
  return { board: current, entries };
}
