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
import { ActionDef, ActionId, Piece, PIECE_DEFS, TargetFilter } from "./pieces";
import {
  GameState,
  pieceAt,
  placePiece,
  removePiece,
  lockPiece,
  exhaustCount,
  isLocked,
} from "./state";
import type { LegalAction, Action } from "./game";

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

function isOnBoard(h: Hex): boolean {
  return Math.abs(h.q) <= 4 && Math.abs(h.r) <= 4 && Math.abs(h.q + h.r) <= 4;
}

// --- Walk reachability (BFS around obstacles) ---

export function bfsReachable(state: GameState, from: Hex, maxSteps: number, piece: Piece): Hex[] {
  const cost = new Map<string, number>();
  cost.set(key(from), 0);
  const queue: [number, Hex][] = [[0, from]];
  const result: Hex[] = [];

  while (queue.length > 0) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, current] = queue.shift()!;

    for (const n of neighbors(current)) {
      if (!isOnBoard(n)) continue;
      if (state.stones.has(key(n))) continue;
      // Crown hex blocks non-kings
      if (equals(n, hex(0, 0)) && piece.role !== "king") continue;
      const nKey = key(n);
      const newCost = c + 1;
      if (newCost > maxSteps) continue;
      if ((cost.get(nKey) ?? Infinity) <= newCost) continue;
      if (state.board.has(nKey)) continue;
      cost.set(nKey, newCost);
      result.push(n);
      queue.push([newCost, n]);
    }
  }

  return result;
}

// --- Data-driven target generation ---

function matchesFilter(state: GameState, to: Hex, piece: Piece, filter: TargetFilter): boolean {
  const occupant = pieceAt(state, to);
  switch (filter) {
    case "enemy-piece":
      return !!occupant && occupant.owner !== piece.owner;

    case "ally-piece":
      return !!occupant && occupant.owner === piece.owner && occupant.id !== piece.id;

    case "any-piece":
      return !!occupant && occupant.id !== piece.id;

    case "empty-hex": // walk reachability is computed by walkTargets, not per-hex filtering
      return !occupant;
  }
}

function walkTargets(
  state: GameState,
  from: Hex,
  piece: Piece,
  actionDef: ActionDef,
  cost: number
): LegalAction[] {
  if (isLocked(state, piece.id)) return [];

  const destinations = bfsReachable(state, from, actionDef.range, piece);

  return destinations.map((to) => ({
    from,
    to,
    cost,
    actionId: actionDef.id,
    overlay: actionDef.overlay,
  }));
}

export function getActionTargets(
  state: GameState,
  from: Hex,
  piece: Piece,
  actionDef: ActionDef,
  usedCount: number
): LegalAction[] {
  const cost = actionDef.cost * (usedCount + 1);
  if (cost > state.mana[state.currentPlayer]) return [];

  if (actionDef.effect === "walk") return walkTargets(state, from, piece, actionDef, cost);

  // rally needs special pre-check: target must have a valid pull destination
  const isRally = actionDef.effect === "rally";

  const candidates = actionDef.range === 1 ? neighbors(from) : hexRange(from, actionDef.range);
  const actions: LegalAction[] = [];

  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoard(to)) continue;
    if (actionDef.requiresLos && !hasLineOfSight(state, from, to)) continue;
    if (!matchesFilter(state, to, piece, actionDef.targetFilter)) continue;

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

    actions.push({
      from,
      to,
      cost,
      actionId: actionDef.id,
      overlay: actionDef.overlay,
    });
  }

  return actions;
}

// --- Data-driven resolution ---

export function resolveAction(state: GameState, action: Action, piece: Piece): GameState {
  const actionDef = PIECE_DEFS[piece.type].actions.find((a) => a.id === action.actionId);
  if (!actionDef) return state;

  const to = action.to;

  switch (actionDef.effect) {
    case "kill": {
      const target = pieceAt(state, to);
      if (!target) return state;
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

    case "walk":
      // Walk resolution needs board features (trampolines, pickups, crown) owned by game.ts
      return state;

    case "teleport-kill": {
      const target = pieceAt(state, to);
      if (!target) return state;
      let next = removePiece(state, action.from!);
      next = removePiece(next, to);
      next = placePiece(next, to, piece);
      return next;
    }
  }
}

export type ActionTargetFn = (state: GameState, from: Hex, piece: Piece) => LegalAction[];

export const ACTION_TARGETS: Record<ActionId, ActionTargetFn> = {
  rally: (state, from, piece) => getActionTargetsById(state, from, piece, "rally"),
  melee: (state, from, piece) => getActionTargetsById(state, from, piece, "melee"),
  swap: (state, from, piece) => getActionTargetsById(state, from, piece, "swap"),
  lock: (state, from, piece) => getActionTargetsById(state, from, piece, "lock"),
  strike: (state, from, piece) => getActionTargetsById(state, from, piece, "strike"),
  shoot: (state, from, piece) => getActionTargetsById(state, from, piece, "shoot"),
  walk: (state, from, piece) => getActionTargetsById(state, from, piece, "walk"),
};

function getActionTargetsById(
  state: GameState,
  from: Hex,
  piece: Piece,
  id: ActionId
): LegalAction[] {
  const def = PIECE_DEFS[piece.type].actions.find((a) => a.id === id);
  if (!def) return [];
  const used = exhaustCount(state, piece.id);
  return getActionTargets(state, from, piece, def, used);
}

export type ActionHandler = (state: GameState, action: Action, piece: Piece) => GameState;

/** Handlers resolved entirely here. Walk is resolved in game.ts (it touches board features). */
export const ACTION_HANDLERS: Record<Exclude<ActionId, "walk">, ActionHandler> = {
  rally: resolveAction,
  melee: resolveAction,
  swap: resolveAction,
  lock: resolveAction,
  strike: resolveAction,
  shoot: resolveAction,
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
