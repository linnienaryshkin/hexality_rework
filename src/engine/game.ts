import { Hex, hex, equals, range, key, neighbors } from "./hex";
import { Piece, PieceType, PlayerId, ENERGY_COSTS, MOVE_RANGE, ATTACK_RANGE } from "./pieces";
import { GameState, pieceAt, placePiece, removePiece, spendEnergy, recordUse, useCount } from "./state";

export type ActionKind = "move" | "attack" | "end-turn";

export interface Action {
  kind: ActionKind;
  from?: Hex;
  to: Hex;
}

// --- Board ---

const BOARD_RADIUS = 4;

export function boardHexes(): Hex[] {
  const results: Hex[] = [];
  for (let q = -BOARD_RADIUS; q <= BOARD_RADIUS; q++) {
    for (let r = -BOARD_RADIUS; r <= BOARD_RADIUS; r++) {
      if (Math.abs(q + r) <= BOARD_RADIUS) results.push(hex(q, r));
    }
  }
  return results;
}

export function isOnBoard(h: Hex): boolean {
  return (
    Math.abs(h.q) <= BOARD_RADIUS &&
    Math.abs(h.r) <= BOARD_RADIUS &&
    Math.abs(h.q + h.r) <= BOARD_RADIUS
  );
}

// Symmetric stone pairs — mirrored so neither side is disadvantaged
const STONE_HEXES: Hex[] = [
  hex(-2, 0), hex(2, 0),   // left/right flanks
  hex(-1, 2), hex(1, -2),  // mid-field diagonals
  hex(2, -4), hex(-2, 4),  // deep flanks near kings (but not blocking them)
  hex(0, 2),  hex(0, -2),  // center corridor blockers
];

// Symmetric swamp pairs — cost +1 move step to enter
const SWAMP_HEXES: Hex[] = [
  hex(-1, -1), hex(1, 1),  // center-zone flanks
  hex(2, -2),  hex(-2, 2), // mid-field diagonals
];

function makeStones(): Set<string> {
  return new Set(STONE_HEXES.map(key));
}

function makeSwamps(): Set<string> {
  return new Set(SWAMP_HEXES.map(key));
}

function makePiece(type: PieceType, owner: PlayerId, index: number): Piece {
  return { id: `${owner}-${type}-${index}`, type, owner };
}

export function createInitialState(): GameState {
  const stones = makeStones();
  const swamps = makeSwamps();
  let state: GameState = {
    board: new Map(),
    stones,
    swamps,
    energy: [1, 1],
    maxEnergy: [1, 1],
    usedThisTurn: new Map(),
    turn: 0,
    currentPlayer: 0,
    winner: null,
  };

  // Player 0 (Kingdom) — bottom half, king captured in enemy backline
  state = placePiece(state, hex(0, -4),  makePiece("king",   0, 0));
  state = placePiece(state, hex(-2, 3),  makePiece("pawn",   0, 0));
  state = placePiece(state, hex(-1, 3),  makePiece("pawn",   0, 1));
  state = placePiece(state, hex(0, 3),   makePiece("warden", 0, 0));
  state = placePiece(state, hex(1, 2),   makePiece("scout",  0, 0));
  state = placePiece(state, hex(2, 1),   makePiece("pawn",   0, 2));

  // Player 1 (Dominion) — top half, king captured in enemy backline
  state = placePiece(state, hex(0, 4),   makePiece("king",   1, 0));
  state = placePiece(state, hex(2, -3),  makePiece("pawn",   1, 0));
  state = placePiece(state, hex(1, -3),  makePiece("pawn",   1, 1));
  state = placePiece(state, hex(0, -3),  makePiece("warden", 1, 0));
  state = placePiece(state, hex(-1, -2), makePiece("scout",  1, 0));
  state = placePiece(state, hex(-2, -1), makePiece("pawn",   1, 2));

  return state;
}

// --- Legal moves ---

export interface LegalMove {
  kind: "move" | "attack";
  from: Hex;
  to: Hex;
  cost: number;
}

// Base cost multiplied by (uses + 1) each time same piece is activated this turn
export function actionCost(base: number, timesUsed: number): number {
  return base * (timesUsed + 1);
}

export function getLegalMoves(state: GameState, from: Hex): LegalMove[] {
  const piece = pieceAt(state, from);
  if (!piece || piece.owner !== state.currentPlayer) return [];

  const energy = state.energy[state.currentPlayer];
  const moves: LegalMove[] = [];
  const used = useCount(state, piece.id);

  const moveCost   = actionCost(ENERGY_COSTS[piece.type].move, used);
  const attackCost = actionCost(ENERGY_COSTS[piece.type].attack, used);

  if (energy >= moveCost) {
    const ownKingHex = piece.type !== "king" ? findKing(state, piece.owner) : null;
    const reachable = bfsReachable(state, from, MOVE_RANGE[piece.type], ownKingHex);
    for (const to of reachable) {
      const occupant = pieceAt(state, to);
      // Can land on empty hex or on own king (rescue)
      if (!occupant || (ownKingHex && equals(to, ownKingHex))) {
        moves.push({ kind: "move", from, to, cost: moveCost });
      }
    }
  }

  if (attackCost > 0 && energy >= attackCost) {
    const candidates = range(from, ATTACK_RANGE[piece.type]).filter(h => !equals(h, from));
    for (const to of candidates) {
      if (!isOnBoard(to)) continue;
      const target = pieceAt(state, to);
      if (target && target.owner !== state.currentPlayer && target.type !== "king") {
        moves.push({ kind: "attack", from, to, cost: attackCost });
      }
    }
  }

  return moves;
}

function bfsReachable(state: GameState, from: Hex, maxSteps: number, stopAt?: Hex | null): Hex[] {
  // Dijkstra-style: track minimum cost to reach each hex (swamp costs 2, others 1)
  const cost = new Map<string, number>();
  cost.set(key(from), 0);
  // [costSoFar, hex]
  const queue: [number, Hex][] = [[0, from]];
  const result: Hex[] = [];

  while (queue.length > 0) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, current] = queue.shift()!;

    for (const n of neighbors(current)) {
      if (!isOnBoard(n)) continue;
      if (state.stones.has(key(n))) continue;
      const nKey = key(n);
      const step = state.swamps.has(nKey) ? 2 : 1;
      const newCost = c + step;
      if (newCost > maxSteps) continue;
      if ((cost.get(nKey) ?? Infinity) <= newCost) continue;
      const occupant = pieceAt(state, n);
      const isKingDest = stopAt && equals(n, stopAt);
      if (occupant && !isKingDest) continue;
      cost.set(nKey, newCost);
      result.push(n);
      if (!occupant) queue.push([newCost, n]);
    }
  }

  return result;
}

// --- Apply action ---

export function applyAction(state: GameState, action: Action): GameState {
  if (action.kind === "end-turn") return endTurn(state);

  const from = action.from!;
  const piece = pieceAt(state, from);
  if (!piece) return state;

  const used = useCount(state, piece.id);
  const cost =
    action.kind === "move"
      ? actionCost(ENERGY_COSTS[piece.type].move, used)
      : actionCost(ENERGY_COSTS[piece.type].attack, used);

  if (state.energy[state.currentPlayer] < cost) return state;

  let next = spendEnergy(state, cost);
  next = recordUse(next, piece.id);

  if (action.kind === "move") {
    // Check rescue before placing — placePiece would overwrite the king in the map
    const rescued = checkRescue(next, action.to, piece);
    next = removePiece(next, from);
    next = placePiece(next, action.to, piece);
    if (rescued) next = { ...next, winner: piece.owner };
  } else {
    next = removePiece(next, action.to);
    next = checkAnnihilation(next, piece.owner);
  }

  return next;
}

// Returns true if landing on this hex rescues own king
function checkRescue(state: GameState, landedOn: Hex, mover: Piece): boolean {
  if (mover.type === "king") return false;
  const kingHex = findKing(state, mover.owner);
  return kingHex !== null && equals(landedOn, kingHex);
}

function findKing(state: GameState, owner: PlayerId): Hex | null {
  for (const [k, piece] of state.board) {
    if (piece.type === "king" && piece.owner === owner) {
      const [q, r] = k.split(",").map(Number);
      return { q, r };
    }
  }
  return null;
}

function checkAnnihilation(state: GameState, attacker: PlayerId): GameState {
  const opponent = (1 - attacker) as PlayerId;
  const enemyFightingPiecesRemain = [...state.board.values()].some(
    (p) => p.owner === opponent && p.type !== "king"
  );
  if (!enemyFightingPiecesRemain) {
    return { ...state, winner: attacker };
  }
  return state;
}

export function endTurn(state: GameState): GameState {
  const next: PlayerId = state.currentPlayer === 0 ? 1 : 0;
  const turn = state.turn + 1;
  const maxEnergy = [...state.maxEnergy] as [number, number];
  maxEnergy[next] = Math.min(10, maxEnergy[next] + 1);
  const energy = [...state.energy] as [number, number];
  energy[next] = maxEnergy[next];

  return {
    ...state,
    currentPlayer: next,
    turn,
    energy,
    maxEnergy,
    usedThisTurn: new Map(), // reset on turn end
  };
}
