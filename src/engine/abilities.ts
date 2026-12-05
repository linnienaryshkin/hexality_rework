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
  lockPiece,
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

function meleeTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "melee", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  for (const to of neighbors(from)) {
    if (!isOnBoardCheck(to)) continue;
    const occupant = pieceAt(state, to);
    if (occupant && occupant.owner !== piece.owner) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "melee", overlay: "attack" });
    }
  }
  return moves;
}

function strikeTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  // Assassin: target isolated enemy (no allied pieces adjacent to target) within range 3
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "strike", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const candidates = hexRange(from, 3);
  for (const to of candidates) {
    if (equals(to, from)) continue;
    if (!isOnBoardCheck(to)) continue;
    const target = pieceAt(state, to);
    if (!target || target.owner === piece.owner) continue;

    // Target must be isolated: no enemy (target's allies) adjacent to it
    const isolated = neighbors(to).every((n) => {
      const occ = pieceAt(state, n);
      return !occ || occ.owner !== target.owner || equals(n, to);
    });
    if (isolated) {
      moves.push({ kind: "ability", from, to, cost, abilityId: "strike", overlay: "attack" });
    }
  }
  return moves;
}

function shootTargets(state: GameState, from: Hex, piece: Piece): LegalMove[] {
  const moves: LegalMove[] = [];
  const cost = getAbilityCost(piece, "shoot", state.usedThisTurn.get(piece.id) ?? 0);
  if (cost > state.energy[state.currentPlayer]) return [];

  const abilityRange = PIECE_DEFS[piece.type].abilities.find((a) => a.id === "shoot")!.range;
  const candidates = hexRange(from, abilityRange);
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

export const ABILITY_TARGETS: Record<AbilityId, AbilityTargetFn> = {
  rally: rallyTargets,
  melee: meleeTargets,
  swap: swapTargets,
  lock: lockTargets,
  strike: strikeTargets,
  shoot: shootTargets,
};

// --- Ability Resolution ---

export type AbilityHandler = (state: GameState, action: Action, piece: Piece) => GameState;

function resolveMelee(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;
  if (isGuarded(state, target.id)) {
    const guardedUntilTurn = new Map(state.guardedUntilTurn);
    guardedUntilTurn.delete(target.id);
    return { ...state, guardedUntilTurn };
  }
  return removePiece(state, action.to);
}

function resolveStrike(state: GameState, action: Action, piece: Piece): GameState {
  // Assassin teleports to target's hex and kills them
  const target = pieceAt(state, action.to);
  if (!target) return state;

  let next = removePiece(state, action.from!);
  // Kill target (respecting guard)
  if (isGuarded(next, target.id)) {
    const guardedUntilTurn = new Map(next.guardedUntilTurn);
    guardedUntilTurn.delete(target.id);
    next = { ...next, guardedUntilTurn };
  } else {
    next = removePiece(next, action.to);
  }
  // Teleport assassin to target's hex
  next = placePiece(next, action.to, piece);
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

function resolveLock(state: GameState, action: Action, _piece: Piece): GameState {
  const target = pieceAt(state, action.to);
  if (!target) return state;
  return lockPiece(state, target.id, state.turn + 1);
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

export const ABILITY_HANDLERS: Record<AbilityId, AbilityHandler> = {
  rally: resolveRally,
  melee: resolveMelee,
  swap: resolveSwap,
  lock: resolveLock,
  strike: resolveStrike,
  shoot: resolveShoot,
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
