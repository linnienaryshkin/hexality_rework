import {
  Hex,
  hex,
  key,
  equals,
  neighbors,
  distance,
  add,
  subtract,
  DIRECTIONS,
  range as hexRange,
} from "./hex";
import { MoveDef, MoveId, Piece, PIECE_DEFS, TargetFilter } from "./pieces";
import {
  GameState,
  pieceAt,
  placePiece,
  removePiece,
  lockPiece,
  isGuarded,
  exhaustCount,
} from "./state";
import type { LegalMove, Action } from "./game";

// --- Line of Sight ---

export function hasLineOfSight(state: GameState, from: Hex, to: Hex): boolean {
  const n = distance(from, to);
  if (n <= 1) return true;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const q = from.q + (to.q - from.q) * t;
    const r = from.r + (to.r - from.r) * t;
    const rounded = hexRound(q, r);
    if (equals(rounded, from) || equals(rounded, to)) continue;
    if (state.stones.has(key(rounded))) return false;
    if (state.board.has(key(rounded))) return false;
  }
  return true;
}

function hexRound(q: number, r: number): Hex {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return hex(rq, rr);
}

// --- Straight Line Reachable (Chariot) ---

export function straightLineReachable(
  state: GameState,
  from: Hex,
  maxSteps: number,
  piece: Piece
): { moves: Hex[]; ramTargets: { landHex: Hex; enemyHex: Hex }[] } {
  const moves: Hex[] = [];
  const ramTargets: { landHex: Hex; enemyHex: Hex }[] = [];
  const CENTER = hex(0, 0);

  for (const dir of DIRECTIONS) {
    for (let step = 1; step <= maxSteps; step++) {
      const target = hex(from.q + dir.q * step, from.r + dir.r * step);

      if (!isOnBoard(target)) break;
      if (state.stones.has(key(target))) break;
      if (equals(target, CENTER) && piece.role !== "king") break;

      const occupant = pieceAt(state, target);
      if (occupant) {
        if (occupant.owner === piece.owner) break;
        const landHex = hex(from.q + dir.q * (step - 1), from.r + dir.r * (step - 1));
        if (!equals(landHex, from)) {
          ramTargets.push({ landHex, enemyHex: target });
        }
        break;
      }

      moves.push(target);
    }
  }
  return { moves, ramTargets };
}

function isOnBoard(h: Hex): boolean {
  return Math.abs(h.q) <= 4 && Math.abs(h.r) <= 4 && Math.abs(h.q + h.r) <= 4;
}

// --- Data-driven target generation ---

function matchesFilter(state: GameState, to: Hex, piece: Piece, filter: TargetFilter): boolean {
  const occupant = pieceAt(state, to);
  switch (filter) {
    case "enemy-piece":
      return !!occupant && occupant.owner !== piece.owner;

    case "enemy-or-stone": // stones are indestructible; treat same as enemy-piece
      return !!occupant && occupant.owner !== piece.owner;

    case "ally-piece":
      return !!occupant && occupant.owner === piece.owner && occupant.id !== piece.id;

    case "any-piece":
      return !!occupant && occupant.id !== piece.id;

    case "stone":
      return false;
  }
}

export function getMoveTargets(
  state: GameState,
  from: Hex,
  piece: Piece,
  moveDef: MoveDef,
  usedCount: number
): LegalMove[] {
  const cost = moveDef.cost * (usedCount + 1);
  if (cost > state.mana[state.currentPlayer]) return [];

  // rally needs special pre-check: target must have a valid pull destination
  const isRally = moveDef.effect === "rally";

  const candidates = moveDef.range === 1 ? neighbors(from) : hexRange(from, moveDef.range);
  const moves: LegalMove[] = [];

  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoard(to)) continue;
    if (moveDef.requiresLos && !hasLineOfSight(state, from, to)) continue;
    if (!matchesFilter(state, to, piece, moveDef.targetFilter)) continue;

    if (isRally) {
      const pullHex = hexToward(to, from);
      if (
        !pullHex ||
        !isOnBoard(pullHex) ||
        state.stones.has(key(pullHex)) ||
        state.board.has(key(pullHex))
      )
        continue;
    }

    moves.push({
      kind: "named",
      from,
      to,
      cost,
      moveId: moveDef.id,
      overlay: moveDef.overlay,
    });
  }

  return moves;
}

// --- Data-driven resolution ---

export function resolveMove(state: GameState, action: Action, piece: Piece): GameState {
  const moveDef = PIECE_DEFS[piece.type].moves.find((a) => a.id === action.moveId);
  if (!moveDef) return state;

  const to = action.to;

  switch (moveDef.effect) {
    case "kill": {
      const target = pieceAt(state, to);
      if (!target) return state;
      if (isGuarded(state, target.id)) {
        const guardedUntilTurn = new Map(state.guardedUntilTurn);
        guardedUntilTurn.delete(target.id);
        return { ...state, guardedUntilTurn };
      }
      return removePiece(state, to);
    }

    case "damage-stone":
      return state;

    case "kill-or-damage-stone": {
      const target = pieceAt(state, to);
      if (!target) return state;
      if (isGuarded(state, target.id)) {
        const guardedUntilTurn = new Map(state.guardedUntilTurn);
        guardedUntilTurn.delete(target.id);
        return { ...state, guardedUntilTurn };
      }
      return removePiece(state, to);
    }

    case "lock": {
      const target = pieceAt(state, to);
      if (!target) return state;
      return lockPiece(state, target.id, state.turn + 1);
    }

    case "swap": {
      const hex2 = action.to2!;
      const piece1 = pieceAt(state, to);
      const piece2 = pieceAt(state, hex2);
      if (!piece1 || !piece2) return state;
      let next = removePiece(state, to);
      next = removePiece(next, hex2);
      next = placePiece(next, to, piece2);
      next = placePiece(next, hex2, piece1);
      return next;
    }

    case "rally": {
      const target = pieceAt(state, to);
      if (!target) return state;
      const pullHex = hexToward(to, action.from!);
      if (
        !pullHex ||
        !isOnBoard(pullHex) ||
        state.stones.has(key(pullHex)) ||
        state.board.has(key(pullHex))
      )
        return state;
      let next = removePiece(state, to);
      next = placePiece(next, pullHex, target);
      return next;
    }

    case "teleport-kill": {
      const target = pieceAt(state, to);
      if (!target) return state;
      let next = removePiece(state, action.from!);
      if (isGuarded(next, target.id)) {
        const guardedUntilTurn = new Map(next.guardedUntilTurn);
        guardedUntilTurn.delete(target.id);
        next = { ...next, guardedUntilTurn };
      } else {
        next = removePiece(next, to);
      }
      next = placePiece(next, to, piece);
      return next;
    }
  }
}

export type MoveTargetFn = (state: GameState, from: Hex, piece: Piece) => LegalMove[];

export const MOVE_TARGETS: Record<MoveId, MoveTargetFn> = {
  rally: (state, from, piece) => getMoveTargetsById(state, from, piece, "rally"),
  melee: (state, from, piece) => getMoveTargetsById(state, from, piece, "melee"),
  swap: (state, from, piece) => getMoveTargetsById(state, from, piece, "swap"),
  lock: (state, from, piece) => getMoveTargetsById(state, from, piece, "lock"),
  strike: (state, from, piece) => getMoveTargetsById(state, from, piece, "strike"),
  shoot: (state, from, piece) => getMoveTargetsById(state, from, piece, "shoot"),
};

function getMoveTargetsById(state: GameState, from: Hex, piece: Piece, id: MoveId): LegalMove[] {
  const def = PIECE_DEFS[piece.type].moves.find((a) => a.id === id);
  if (!def) return [];
  const used = exhaustCount(state, piece.id);
  return getMoveTargets(state, from, piece, def, used);
}

export type MoveHandler = (state: GameState, action: Action, piece: Piece) => GameState;

export const MOVE_HANDLERS: Record<MoveId, MoveHandler> = {
  rally: resolveMove,
  melee: resolveMove,
  swap: resolveMove,
  lock: resolveMove,
  strike: resolveMove,
  shoot: resolveMove,
};

// --- Helpers ---

function hexToward(from: Hex, toward: Hex): Hex | null {
  const diff = subtract(toward, from);
  const d = distance(from, toward);
  if (d === 0) return null;
  let bestDir = DIRECTIONS[0];
  let bestDot = -Infinity;
  for (const dir of DIRECTIONS) {
    const dot = dir.q * diff.q + dir.r * diff.r;
    if (dot > bestDot) {
      bestDot = dot;
      bestDir = dir;
    }
  }
  return add(from, bestDir);
}
