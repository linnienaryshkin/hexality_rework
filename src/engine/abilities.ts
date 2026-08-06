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
import { AbilityId, Piece, PIECE_DEFS } from "./pieces";
import {
  GameState,
  pieceAt,
  placePiece,
  removePiece,
  damageStone,
  guardPiece,
  lockPiece,
  inspirePiece,
  setWarDrum,
  isGuarded,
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

      if (!isOnBoardCheck(target)) break;
      if (state.stones.has(key(target))) break;

      // Center hex blocks non-kings
      if (equals(target, CENTER) && piece.role !== "king") break;

      const occupant = pieceAt(state, target);
      if (occupant) {
        // Ally blocks further movement
        if (occupant.owner === piece.owner) break;
        // Enemy: Ram target — Chariot stops before, enemy dies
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

function isOnBoardCheck(h: Hex): boolean {
  return Math.abs(h.q) <= 4 && Math.abs(h.r) <= 4 && Math.abs(h.q + h.r) <= 4;
}

// --- Ability Target Generation ---

export type AbilityTargetFn = (state: GameState, from: Hex, piece: Piece) => LegalMove[];

function getAbilityCost(piece: Piece, abilityId: AbilityId, usedCount: number): number {
  const def = PIECE_DEFS[piece.type];
  const ability = def.abilities.find((a) => a.id === abilityId);
  if (!ability) return Infinity;
  return ability.cost * (usedCount + 1);
}

const CENTER_HEX = hex(0, 0);

function chargeTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  // Charge uses BFS like a move but IS the ability — Vanguard moves there + pushes
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "charge", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const reachable = bfsReachableInternal(
    state,
    from,
    PIECE_DEFS[piece.type].abilities[0].range,
    piece
  );
  for (const to of reachable) {
    moves.push({ kind: "ability", from, to, cost, abilityId: "charge", overlay: "attack" });
  }
  return moves;
}

function shootTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "shoot", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const candidates = hexRange(from, 3);
  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoardCheck(to)) continue;
    if (!hasLineOfSight(state, from, to)) continue;

    const occupant = pieceAt(state, to);
    if (occupant && occupant.owner !== piece.owner) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "shoot", overlay: "attack" });
    }
    // Can also shoot stones
    if (state.stones.has(key(to))) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "shoot", overlay: "attack" });
    }
  }
  return moves;
}

function guardTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "guard", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  for (const to of neighbors(from)) {
    if (!isOnBoardCheck(to)) continue;
    const occupant = pieceAt(state, to);
    if (occupant && occupant.owner === piece.owner && occupant.id !== piece.id) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "guard", overlay: "support" });
    }
  }
  return moves;
}

function ramTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "ram", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const { ramTargets: targets } = straightLineReachable(
    state,
    from,
    PIECE_DEFS[piece.type].moveRange,
    piece
  );
  for (const { enemyHex } of targets) {
    moves.push({ kind: "ability", from, to: enemyHex, cost, abilityId: "ram", overlay: "attack" });
  }
  return moves;
}

function swapTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  // Returns valid first-targets for swap (any piece within range 3 except self)
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "swap", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const candidates = hexRange(from, 3);
  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoardCheck(to)) continue;
    const occupant = pieceAt(state, to);
    if (occupant && occupant.id !== piece.id) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "swap", overlay: "support" });
    }
  }
  return moves;
}

function pullTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "pull", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const candidates = hexRange(from, 2);
  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoardCheck(to)) continue;
    const occupant = pieceAt(state, to);
    if (occupant && occupant.owner !== piece.owner) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "pull", overlay: "attack" });
    }
  }
  return moves;
}

function lockTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "lock", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const candidates = hexRange(from, 2);
  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoardCheck(to)) continue;
    const occupant = pieceAt(state, to);
    if (occupant && occupant.owner !== piece.owner) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "lock", overlay: "support" });
    }
  }
  return moves;
}

function placeStoneTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "place-stone", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  for (const to of neighbors(from)) {
    if (!isOnBoardCheck(to)) continue;
    if (equals(to, CENTER_HEX)) continue;
    if (state.stones.has(key(to))) continue;
    if (state.board.has(key(to))) continue;
    if (state.swamps.has(key(to))) continue;
    moves.push({ kind: "ability", from, to, cost, abilityId: "place-stone", overlay: "terrain" });
  }
  return moves;
}

function destroyStoneTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "destroy-stone", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  for (const to of neighbors(from)) {
    if (!isOnBoardCheck(to)) continue;
    if (state.stones.has(key(to))) {
      moves.push({
        kind: "ability",
        from,
        to,
        cost,
        abilityId: "destroy-stone",
        overlay: "terrain",
      });
    }
  }
  return moves;
}

function rallyTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "rally", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const candidates = hexRange(from, 2);
  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoardCheck(to)) continue;
    const occupant = pieceAt(state, to);
    if (occupant && occupant.owner === piece.owner && occupant.id !== piece.id) {
      // Check that there's a valid hex 1 step toward king for the ally to land on
      const pullHex = hexToward(to, from);
      if (
        pullHex &&
        isOnBoardCheck(pullHex) &&
        !state.stones.has(key(pullHex)) &&
        !state.board.has(key(pullHex))
      ) {
        moves.push({ kind: "ability", from, to, cost, abilityId: "rally", overlay: "support" });
      }
    }
  }
  return moves;
}

function decreeTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "decree", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  for (const [k, occupant] of state.board) {
    if (occupant.owner === piece.owner && occupant.id !== piece.id) {
      const used = state.usedThisTurn.get(occupant.id) ?? 0;
      if (used > 0) {
        const [q, r] = k.split(",").map(Number);
        moves.push({
          kind: "ability",
          from,
          to: hex(q, r),
          cost,
          abilityId: "decree",
          overlay: "support",
        });
      }
    }
  }
  return moves;
}

function inspireTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "inspire", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const candidates = hexRange(from, 2);
  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoardCheck(to)) continue;
    const occupant = pieceAt(state, to);
    if (occupant && occupant.owner === piece.owner && occupant.id !== piece.id) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "inspire", overlay: "support" });
    }
  }
  return moves;
}

function warDrumTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const cost = getAbilityCost(piece, "war-drum", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  // Self-cast: check if there are allies within 2 to buff
  const candidates = hexRange(from, 2);
  const hasAlly = candidates.some((h) => {
    if (equals(h, from)) return false;
    const occ = pieceAt(state, h);
    return occ !== undefined && occ.owner === piece.owner;
  });

  if (!hasAlly) return [];
  return [{ kind: "ability", from, to: from, cost, abilityId: "war-drum", overlay: "support" }];
}

export const ABILITY_TARGETS: Record<AbilityId, AbilityTargetFn> = {
  charge: chargeTargets,
  shoot: shootTargets,
  guard: guardTargets,
  ram: ramTargets,
  swap: swapTargets,
  pull: pullTargets,
  lock: lockTargets,
  "place-stone": placeStoneTargets,
  "destroy-stone": destroyStoneTargets,
  rally: rallyTargets,
  decree: decreeTargets,
  inspire: inspireTargets,
  "war-drum": warDrumTargets,
};

// --- Ability Resolution ---

export type AbilityHandler = (state: GameState, action: Action, piece: Piece) => GameState;

function resolveCharge(state: GameState, action: Action, piece: Piece): GameState {
  // Move Vanguard to target hex
  let next = removePiece(state, action.from!);
  next = placePiece(next, action.to, piece);

  // Push all adjacent enemies 1 hex away from Vanguard's new position
  for (const adj of neighbors(action.to)) {
    if (!isOnBoardCheck(adj)) continue;
    const occupant = pieceAt(next, adj);
    if (occupant && occupant.owner !== piece.owner) {
      const pushDir = subtract(adj, action.to);
      const pushTo = add(adj, pushDir);
      if (isOnBoardCheck(pushTo) && !next.stones.has(key(pushTo)) && !next.board.has(key(pushTo))) {
        next = removePiece(next, adj);
        next = placePiece(next, pushTo, occupant);
      }
      // If push destination is blocked, enemy stays (no kill)
    }
  }
  return next;
}

function resolveShoot(state: GameState, action: Action, _piece: Piece): GameState {
  // Check if targeting a stone
  if (state.stones.has(key(action.to))) {
    return damageStone(state, action.to);
  }
  // Kill target piece
  const target = pieceAt(state, action.to);
  if (target && isGuarded(state, target.id)) {
    const guardedUntilTurn = new Map(state.guardedUntilTurn);
    guardedUntilTurn.delete(target.id);
    return { ...state, guardedUntilTurn };
  }
  return removePiece(state, action.to);
}

function resolveGuard(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;
  return guardPiece(state, target.id, state.turn + 1);
}

function resolveRam(state: GameState, action: Action, piece: Piece): GameState {
  // Chariot stops 1 hex before target, enemy dies
  const enemyHex = action.to;
  const dir = hexDirectionFrom(action.from!, enemyHex);
  const dist = distance(action.from!, enemyHex);
  const landHex = hex(action.from!.q + dir.q * (dist - 1), action.from!.r + dir.r * (dist - 1));

  let next = removePiece(state, action.from!);
  next = placePiece(next, landHex, piece);

  // Check if targeting a stone
  if (next.stones.has(key(enemyHex))) {
    return damageStone(next, enemyHex);
  }

  const target = pieceAt(next, enemyHex);
  if (target && isGuarded(next, target.id)) {
    const guardedUntilTurn = new Map(next.guardedUntilTurn);
    guardedUntilTurn.delete(target.id);
    return { ...next, guardedUntilTurn };
  }
  return removePiece(next, enemyHex);
}

function resolveSwap(state: GameState, action: Action, _piece: Piece): GameState {
  const hex1 = action.to;
  const hex2 = action.to2!;
  const piece1 = pieceAt(state, hex1);
  const piece2 = pieceAt(state, hex2);
  if (!piece1 || !piece2) return state;

  let next = removePiece(state, hex1);
  next = removePiece(next, hex2);
  next = placePiece(next, hex1, piece2);
  next = placePiece(next, hex2, piece1);
  return next;
}

function resolvePull(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;

  // Pull enemy toward Magnet: find hex 1 step closer
  const pullHex = hexToward(action.to, action.from!);
  if (
    !pullHex ||
    !isOnBoardCheck(pullHex) ||
    state.stones.has(key(pullHex)) ||
    state.board.has(key(pullHex))
  ) {
    return state;
  }

  let next = removePiece(state, action.to);
  next = placePiece(next, pullHex, target);
  return next;
}

function resolveLock(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;
  return lockPiece(state, target.id, state.turn + 1);
}

function resolvePlaceStone(state: GameState, action: Action, _piece: Piece): GameState {
  const stones = new Map(state.stones);
  stones.set(key(action.to), 2);
  return { ...state, stones };
}

function resolveDestroyStone(state: GameState, action: Action, _piece: Piece): GameState {
  const stones = new Map(state.stones);
  stones.delete(key(action.to));
  return { ...state, stones };
}

function resolveRally(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;

  const pullHex = hexToward(action.to, action.from!);
  if (
    !pullHex ||
    !isOnBoardCheck(pullHex) ||
    state.stones.has(key(pullHex)) ||
    state.board.has(key(pullHex))
  ) {
    return state;
  }

  let next = removePiece(state, action.to);
  next = placePiece(next, pullHex, target);
  return next;
}

function resolveDecree(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;
  const usedThisTurn = new Map(state.usedThisTurn);
  usedThisTurn.set(target.id, 0);
  return { ...state, usedThisTurn };
}

function resolveInspire(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;
  return inspirePiece(state, target.id);
}

function resolveWarDrum(state: GameState, action: Action, piece: Piece): GameState {
  const from = action.from!;
  const candidates = hexRange(from, 2);
  const ids: string[] = [];
  for (const h of candidates) {
    if (equals(h, from)) continue;
    const occ = pieceAt(state, h);
    if (occ && occ.owner === piece.owner) {
      ids.push(occ.id);
    }
  }
  return setWarDrum(state, ids);
}

export const ABILITY_HANDLERS: Record<AbilityId, AbilityHandler> = {
  charge: resolveCharge,
  shoot: resolveShoot,
  guard: resolveGuard,
  ram: resolveRam,
  swap: resolveSwap,
  pull: resolvePull,
  lock: resolveLock,
  "place-stone": resolvePlaceStone,
  "destroy-stone": resolveDestroyStone,
  rally: resolveRally,
  decree: resolveDecree,
  inspire: resolveInspire,
  "war-drum": resolveWarDrum,
};

// --- Helpers ---

function hexToward(from: Hex, toward: Hex): Hex | null {
  const diff = subtract(toward, from);
  const d = distance(from, toward);
  if (d === 0) return null;
  // Find which of the 6 directions is closest to the direction from→toward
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

function hexDirectionFrom(from: Hex, to: Hex): Hex {
  const diff = subtract(to, from);
  const d = distance(from, to);
  if (d === 0) return hex(0, 0);
  // Normalize to unit direction
  for (const dir of DIRECTIONS) {
    if (dir.q * d === diff.q && dir.r * d === diff.r) return dir;
  }
  // Fallback: find closest direction
  let bestDir = DIRECTIONS[0];
  let bestDot = -Infinity;
  for (const dir of DIRECTIONS) {
    const dot = dir.q * diff.q + dir.r * diff.r;
    if (dot > bestDot) {
      bestDot = dot;
      bestDir = dir;
    }
  }
  return bestDir;
}

// Internal BFS for ability targeting (same as game.ts bfsReachable but scoped here)
function bfsReachableInternal(state: GameState, from: Hex, maxSteps: number, piece: Piece): Hex[] {
  const cost = new Map<string, number>();
  cost.set(key(from), 0);
  const queue: [number, Hex][] = [[0, from]];
  const result: Hex[] = [];

  while (queue.length > 0) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, current] = queue.shift()!;

    for (const n of neighbors(current)) {
      if (!isOnBoardCheck(n)) continue;
      if (state.stones.has(key(n))) continue;
      if (equals(n, CENTER_HEX) && piece.role !== "king") continue;
      const nKey = key(n);
      const step = state.swamps.has(nKey) ? 2 : 1;
      const newCost = c + step;
      if (newCost > maxSteps) continue;
      if ((cost.get(nKey) ?? Infinity) <= newCost) continue;
      const occupant = state.board.get(nKey);
      if (occupant) continue;
      cost.set(nKey, newCost);
      result.push(n);
      queue.push([newCost, n]);
    }
  }

  return result;
}
