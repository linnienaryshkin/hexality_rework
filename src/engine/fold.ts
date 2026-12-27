import { equals, key } from "./hex";
import { EMPTY_BOARD } from "./model";
import type { Actor, Board, BoardOp, BoardPiece, Cell, LogEntry } from "./model";

function sameCell(a: Cell, b: Cell): boolean {
  if (a.type !== b.type || !equals(a.hex, b.hex)) return false;
  if (a.to === undefined && b.to === undefined) return true;
  if (a.to === undefined || b.to === undefined) return false;
  return equals(a.to, b.to);
}

function samePiece(a: BoardPiece, b: BoardPiece): boolean {
  return (
    a.id === b.id &&
    a.type === b.type &&
    a.owner === b.owner &&
    equals(a.hex, b.hex) &&
    a.exhausted === b.exhausted
  );
}

function sameActor(a: Actor, b: Actor): boolean {
  if (a.id !== b.id || a.mana !== b.mana || a.turns !== b.turns) return false;
  if (a.spawner === undefined && b.spawner === undefined) return true;
  if (a.spawner === undefined || b.spawner === undefined) return false;
  return a.spawner.cooldown === b.spawner.cooldown && a.spawner.drought === b.spawner.drought;
}

/** Applies a single absolute `BoardOp` to a `Board`, returning a new `Board`. */
export function applyOp(board: Board, op: BoardOp): Board {
  switch (op.op) {
    case "cell":
      return {
        ...board,
        hexes: { ...board.hexes, [key(op.cell.hex)]: op.cell },
      };
    case "piece":
      return {
        ...board,
        pieces: { ...board.pieces, [op.piece.id]: op.piece },
      };
    case "pieceRemove": {
      if (!(op.id in board.pieces)) return board;
      const pieces = { ...board.pieces };
      delete pieces[op.id];
      return { ...board, pieces };
    }
    case "actor":
      return {
        ...board,
        actors: { ...board.actors, [op.actor.id]: op.actor },
      };
    case "turn":
      return {
        ...board,
        actorTurn: op.actor,
        turnDeadline: op.deadline,
      };
    case "phase":
      return {
        ...board,
        phase: op.phase,
        phaseComment: op.comment,
        winner: op.winner,
      };
  }
}

/** Applies a `LogEntry`'s diff and advances `offset` to `entry.offset + 1`. */
export function applyEntry(board: Board, entry: LogEntry): Board {
  let next = board;
  for (const op of entry.diff) {
    next = applyOp(next, op);
  }
  return { ...next, offset: entry.offset + 1 };
}

/** Folds log entries over `board` (defaults to `EMPTY_BOARD`). */
export function fold(board: Board = EMPTY_BOARD, entries: readonly LogEntry[] = []): Board {
  let next = board;
  for (const entry of entries) {
    next = applyEntry(next, entry);
  }
  return next;
}

/** Computes the minimal `BoardOp[]` transforming `before` into `after` (ignoring `offset`). */
export function diffBoards(before: Board, after: Board): BoardOp[] {
  const ops: BoardOp[] = [];

  for (const [k, cell] of Object.entries(after.hexes)) {
    const prev = before.hexes[k];
    if (!prev || !sameCell(prev, cell)) {
      ops.push({ op: "cell", cell });
    }
  }

  for (const id of Object.keys(before.pieces)) {
    if (!(id in after.pieces)) {
      ops.push({ op: "pieceRemove", id });
    }
  }
  for (const [id, piece] of Object.entries(after.pieces)) {
    const prev = before.pieces[id];
    if (!prev || !samePiece(prev, piece)) {
      ops.push({ op: "piece", piece });
    }
  }

  for (const [id, actor] of Object.entries(after.actors)) {
    const prev = before.actors[id];
    if (!prev || !sameActor(prev, actor)) {
      ops.push({ op: "actor", actor });
    }
  }

  if (before.actorTurn !== after.actorTurn || before.turnDeadline !== after.turnDeadline) {
    ops.push({ op: "turn", actor: after.actorTurn, deadline: after.turnDeadline });
  }

  if (
    before.phase !== after.phase ||
    before.phaseComment !== after.phaseComment ||
    before.winner !== after.winner
  ) {
    ops.push({
      op: "phase",
      phase: after.phase,
      comment: after.phaseComment,
      winner: after.winner,
    });
  }

  return ops;
}
