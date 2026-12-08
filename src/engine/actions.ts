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
import { GameState, pieceAt, exhaustCount } from "./state";
import { isOnBoard } from "./map";
import { Effect, arrive, kill, swap } from "./stack";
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

// --- Walk reachability (BFS around obstacles) ---

export function bfsReachable(state: GameState, from: Hex, maxSteps: number): Hex[] {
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
  actionDef: ActionDef,
  cost: number
): LegalAction[] {
  const destinations = bfsReachable(state, from, actionDef.range);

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

  if (actionDef.effect === "walk") return walkTargets(state, from, actionDef, cost);

  // rally needs special pre-check: target must have a valid pull destination
  const isRally = actionDef.effect === "rally";

  const candidates = actionDef.range === 1 ? neighbors(from) : hexRange(from, actionDef.range);
  const actions: LegalAction[] = [];

  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoard(to)) continue;
    if (actionDef.requiresLos && !hasLineOfSight(state, from, to)) continue;
    if (!matchesFilter(state, to, piece, actionDef.targetFilter)) continue;
    if (actionDef.effect === "scare" && !straightDirection(from, to)) continue;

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

// --- Data-driven planning ---

/**
 * Turns an action into the effects it pushes onto the Action Stack (in resolution
 * order), or null if the action is invalid in this state. Nothing is mutated here:
 * the stack resolver applies the effects.
 */
export function planAction(state: GameState, action: Action, piece: Piece): Effect[] | null {
  const actionDef = PIECE_DEFS[piece.type].actions.find((a) => a.id === action.actionId);
  if (!actionDef) return null;

  const from = action.from!;
  const to = action.to;

  switch (actionDef.effect) {
    case "kill": {
      const target = pieceAt(state, to);
      return target ? [kill(target.id)] : null;
    }

    case "scare": {
      const target = pieceAt(state, to);
      const dir = straightDirection(from, to);
      if (!target || !dir) return null;
      const dest = add(to, dir);
      // Crushed against the board edge or a stone: only the target dies
      if (!isOnBoard(dest) || state.stones.has(key(dest))) return [kill(target.id)];
      // Crushed into another piece (any owner): both die, target first
      const blocker = pieceAt(state, dest);
      if (blocker) return [kill(target.id), kill(blocker.id)];
      return [arrive(target.id, dest)];
    }

    case "swap": {
      if (!action.to2) return null;
      const piece1 = pieceAt(state, to);
      const piece2 = pieceAt(state, action.to2);
      if (!piece1 || !piece2 || piece1.id === piece2.id) return null;
      return [swap(piece1.id, piece2.id)];
    }

    case "rally": {
      const target = pieceAt(state, to);
      if (!target) return null;
      const pullHex = hexToward(to, from);
      if (
        !pullHex ||
        !isOnBoard(pullHex) ||
        state.stones.has(key(pullHex)) ||
        state.board.has(key(pullHex))
      )
        return null;
      return [arrive(target.id, pullHex)];
    }

    case "walk":
      if (state.board.has(key(to))) return null;
      return [arrive(piece.id, to)];

    case "teleport-kill": {
      const target = pieceAt(state, to);
      if (!target) return null;
      return [kill(target.id), arrive(piece.id, to)];
    }
  }
}

export type ActionTargetFn = (state: GameState, from: Hex, piece: Piece) => LegalAction[];

export const ACTION_TARGETS: Record<ActionId, ActionTargetFn> = {
  rally: (state, from, piece) => getActionTargetsById(state, from, piece, "rally"),
  melee: (state, from, piece) => getActionTargetsById(state, from, piece, "melee"),
  swap: (state, from, piece) => getActionTargetsById(state, from, piece, "swap"),
  scare: (state, from, piece) => getActionTargetsById(state, from, piece, "scare"),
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

// --- Helpers ---

/** The neighbor of `from` that is closest to `toward` (exact for straight lines). */
function hexToward(from: Hex, toward: Hex): Hex | null {
  if (distance(from, toward) === 0) return null;
  let best = add(from, DIRECTIONS[0]);
  let bestDist = distance(best, toward);
  for (const dir of DIRECTIONS) {
    const candidate = add(from, dir);
    const d = distance(candidate, toward);
    if (d < bestDist) {
      best = candidate;
      bestDist = d;
    }
  }
  return best;
}

/** The unit direction from `from` to `to` if they lie on one of the 6 hex axes, else null. */
export function straightDirection(from: Hex, to: Hex): Hex | null {
  const d = distance(from, to);
  if (d === 0) return null;
  const diff = subtract(to, from);
  for (const dir of DIRECTIONS) {
    if (diff.q === dir.q * d && diff.r === dir.r * d) return dir;
  }
  return null;
}
