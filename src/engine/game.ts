import { Hex, hex, equals, key, neighbors } from "./hex";
import {
  Piece,
  PieceType,
  PlayerId,
  PIECE_DEFS,
  AbilityId,
  KingType,
  HeroType,
  PawnType,
  HERO_TYPES,
} from "./pieces";
import {
  GameState,
  pieceAt,
  placePiece,
  removePiece,
  spendMana,
  recordUse,
  useCount,
  isLocked,
  isInspired,
  consumeInspiration,
} from "./state";
import { ABILITY_TARGETS, ABILITY_HANDLERS, straightLineReachable } from "./abilities";

export type ActionKind = "move" | "ability" | "end-turn";

export interface Action {
  kind: ActionKind;
  from?: Hex;
  to: Hex;
  abilityId?: AbilityId;
  to2?: Hex;
}

export interface LegalMove {
  kind: "move" | "ability";
  from: Hex;
  to: Hex;
  cost: number;
  abilityId?: AbilityId;
  overlay: "move" | "attack" | "support" | "hextype";
}

// --- Board ---

const BOARD_RADIUS = 4;
const CENTER_HEX = hex(0, 0);

export { CENTER_HEX };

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

// Symmetric stone pairs
const STONE_HEXES: Hex[] = [
  hex(-2, 0),
  hex(2, 0),
  hex(-1, 2),
  hex(1, -2),
  hex(2, -4),
  hex(-2, 4),
  hex(0, 2),
  hex(0, -2),
];

// Symmetric swamp pairs
const SWAMP_HEXES: Hex[] = [hex(-1, -1), hex(1, 1), hex(2, -2), hex(-2, 2)];

function makeStones(): Map<string, number> {
  const m = new Map<string, number>();
  for (const h of STONE_HEXES) m.set(key(h), 2);
  return m;
}

function makeSwamps(): Set<string> {
  return new Set(SWAMP_HEXES.map(key));
}

// --- Army ---

// Budget: each player gets the king (free) + units totaling UNIT_BUDGET
const UNIT_BUDGET = 7;

interface ArmyResult {
  king: KingType;
  units: (HeroType | PawnType)[];
}

function getValidArmies(): (HeroType | PawnType)[][] {
  const results: (HeroType | PawnType)[][] = [];

  // Try all subsets of heroes (0–3), fill remaining budget with pawns
  const heroSubsets: HeroType[][] = [[]];
  for (const hero of HERO_TYPES) {
    const len = heroSubsets.length;
    for (let i = 0; i < len; i++) {
      heroSubsets.push([...heroSubsets[i], hero]);
    }
  }

  for (const heroes of heroSubsets) {
    const heroCost = heroes.reduce((s, h) => s + PIECE_DEFS[h].armyCost, 0);
    if (heroCost > UNIT_BUDGET) continue;
    const remaining = UNIT_BUDGET - heroCost;

    // Fill remaining with pawns (all combos of soldier cost=1, archer cost=2)
    const soldierCost = PIECE_DEFS["soldier"].armyCost;
    const archerCost = PIECE_DEFS["archer"].armyCost;
    for (let archers = 0; archers * archerCost <= remaining; archers++) {
      const leftover = remaining - archers * archerCost;
      if (leftover % soldierCost !== 0) continue;
      const soldiers = leftover / soldierCost;
      const pawns: PawnType[] = [
        ...Array(soldiers).fill("soldier"),
        ...Array(archers).fill("archer"),
      ];
      if (pawns.length === 0 && heroes.length === 0) continue;
      results.push([...heroes, ...pawns]);
    }
  }
  return results;
}

let cachedArmies: (HeroType | PawnType)[][] | null = null;

function buildArmies(): [ArmyResult, ArmyResult] {
  if (!cachedArmies) cachedArmies = getValidArmies();
  const armies = cachedArmies;

  const units0 = armies[Math.floor(Math.random() * armies.length)];
  const units1 = armies[Math.floor(Math.random() * armies.length)];

  return [
    { king: "king", units: [...units0] },
    { king: "king", units: [...units1] },
  ];
}

function makePiece(type: PieceType, owner: PlayerId, index: number): Piece {
  return { id: `${owner}-${type}-${index}`, type, role: PIECE_DEFS[type].role, owner };
}

// Starting positions: king + up to 7 units per player in a symmetric fan
const PLAYER_0_POSITIONS: Hex[] = [
  hex(0, 3), // king
  hex(-1, 3), // unit 0
  hex(1, 2), // unit 1
  hex(-2, 3), // unit 2
  hex(2, 1), // unit 3
  hex(-3, 4), // unit 4
  hex(3, 1), // unit 5
  hex(-2, 4), // unit 6
];

const PLAYER_1_POSITIONS: Hex[] = [
  hex(0, -3), // king
  hex(1, -3), // unit 0
  hex(-1, -2), // unit 1
  hex(2, -3), // unit 2
  hex(-2, -1), // unit 3
  hex(3, -4), // unit 4
  hex(-3, -1), // unit 5
  hex(2, -4), // unit 6
];

export function createInitialState(): GameState {
  const stones = makeStones();
  const swamps = makeSwamps();
  let state: GameState = {
    board: new Map(),
    stones,
    swamps,
    mana: [1, 1],
    maxMana: [1, 1],
    usedThisTurn: new Map(),
    guardedUntilTurn: new Map(),
    lockedUntilTurn: new Map(),
    inspiredThisTurn: new Set(),
    warDrumActive: new Set(),
    turn: 0,
    currentPlayer: 0,
    winner: null,
  };

  const [army0, army1] = buildArmies();

  // Player 0
  state = placePiece(state, PLAYER_0_POSITIONS[0], makePiece(army0.king, 0, 0));
  for (let i = 0; i < army0.units.length; i++) {
    state = placePiece(state, PLAYER_0_POSITIONS[i + 1], makePiece(army0.units[i], 0, i));
  }

  // Player 1
  state = placePiece(state, PLAYER_1_POSITIONS[0], makePiece(army1.king, 1, 0));
  for (let i = 0; i < army1.units.length; i++) {
    state = placePiece(state, PLAYER_1_POSITIONS[i + 1], makePiece(army1.units[i], 1, i));
  }

  return state;
}

// --- Legal moves ---

export function actionCost(base: number, timesUsed: number): number {
  return base * (timesUsed + 1);
}

export function getLegalMoves(state: GameState, from: Hex): LegalMove[] {
  const piece = pieceAt(state, from);
  if (!piece || piece.owner !== state.currentPlayer) return [];

  const mana = state.mana[state.currentPlayer];
  const moves: LegalMove[] = [];
  const moveUsed = useCount(state, piece.id, "move");
  const inspired = isInspired(state, piece.id);
  const locked = isLocked(state, piece.id);

  // Move generation (unless locked)
  if (!locked) {
    const moveCost = inspired ? 0 : actionCost(PIECE_DEFS[piece.type].moveCost, moveUsed);
    if (mana >= moveCost) {
      const def = PIECE_DEFS[piece.type];
      const moveRange = state.warDrumActive.has(piece.id) ? def.moveRange + 1 : def.moveRange;

      if (def.moveMotion === "straight") {
        const { moves: straightMoves } = straightLineReachable(state, from, moveRange, piece);
        for (const to of straightMoves) {
          moves.push({ kind: "move", from, to, cost: moveCost, overlay: "move" });
        }
      } else {
        const reachable = bfsReachable(state, from, moveRange, piece);
        for (const to of reachable) {
          moves.push({ kind: "move", from, to, cost: moveCost, overlay: "move" });
        }
      }
    }
  }

  // Ability generation
  const def = PIECE_DEFS[piece.type];
  for (const ability of def.abilities) {
    const abilityMoves = ABILITY_TARGETS[ability.id](state, from, piece);
    moves.push(...abilityMoves);
  }

  return moves;
}

function bfsReachable(state: GameState, from: Hex, maxSteps: number, piece: Piece): Hex[] {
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
      // Center hex blocks non-kings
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

// --- Apply action ---

export function applyAction(state: GameState, action: Action): GameState {
  if (action.kind === "end-turn") return endTurn(state);

  const from = action.from!;
  const piece = pieceAt(state, from);
  if (!piece) return state;

  const inspired = isInspired(state, piece.id);

  if (action.kind === "move") {
    const moveUsed = useCount(state, piece.id, "move");
    const moveCost = inspired ? 0 : actionCost(PIECE_DEFS[piece.type].moveCost, moveUsed);
    if (state.mana[state.currentPlayer] < moveCost) return state;

    let next = inspired ? consumeInspiration(state, piece.id) : state;
    next = spendMana(next, moveCost);
    next = recordUse(next, piece.id, "move");
    next = removePiece(next, from);
    next = placePiece(next, action.to, piece);

    // Crown win: king reaches center
    if (piece.role === "king" && equals(action.to, CENTER_HEX)) {
      next = { ...next, winner: piece.owner };
    }

    return next;
  }

  // Ability
  const abilityId = action.abilityId!;
  const abilityDef = PIECE_DEFS[piece.type].abilities.find((a) => a.id === abilityId);
  if (!abilityDef) return state;

  const abilityUsed = useCount(state, piece.id, abilityId);
  const abilityCost = inspired ? 0 : actionCost(abilityDef.cost, abilityUsed);
  if (state.mana[state.currentPlayer] < abilityCost) return state;

  let next = inspired ? consumeInspiration(state, piece.id) : state;
  next = spendMana(next, abilityCost);
  next = recordUse(next, piece.id, abilityId);

  // Resolve ability
  next = ABILITY_HANDLERS[abilityId](next, action, piece);

  // Check regicide: if any king was killed
  next = checkRegicide(next);

  return next;
}

function checkRegicide(state: GameState): GameState {
  // If a king is missing from the board, the other player wins
  let p0King = false;
  let p1King = false;
  for (const [, piece] of state.board) {
    if (piece.role === "king" && piece.owner === 0) p0King = true;
    if (piece.role === "king" && piece.owner === 1) p1King = true;
  }
  if (!p0King) return { ...state, winner: 1 };
  if (!p1King) return { ...state, winner: 0 };
  return state;
}

export function endTurn(state: GameState): GameState {
  const next: PlayerId = state.currentPlayer === 0 ? 1 : 0;
  const turn = state.turn + 1;
  const maxMana = [...state.maxMana] as [number, number];
  maxMana[next] = Math.min(6, maxMana[next] + 1);
  const mana = [...state.mana] as [number, number];
  mana[next] = maxMana[next];

  return {
    ...state,
    currentPlayer: next,
    turn,
    mana,
    maxMana,
    usedThisTurn: new Map(),
    inspiredThisTurn: new Set(),
    warDrumActive: new Set(),
  };
}

export function hasAnyLegalMove(state: GameState): boolean {
  for (const [k, piece] of state.board) {
    if (piece.owner !== state.currentPlayer) continue;
    const [q, r] = k.split(",").map(Number);
    if (getLegalMoves(state, { q, r }).length > 0) return true;
  }
  return false;
}
