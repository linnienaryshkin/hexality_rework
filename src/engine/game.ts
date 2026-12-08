import { Hex, hex, equals, key, neighbors } from "./hex";
import {
  Piece,
  PieceType,
  PlayerId,
  PIECE_DEFS,
  ActionId,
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
  recordExhaustion,
  exhaustCount,
  isLocked,
  isInspired,
  consumeInspiration,
} from "./state";
import { ACTION_TARGETS, ACTION_HANDLERS, straightLineReachable } from "./actions";

export type ActionKind = "walk" | "named" | "end-turn";

export interface Action {
  kind: ActionKind;
  from?: Hex;
  to: Hex;
  actionId?: ActionId;
  to2?: Hex;
}

export interface LegalAction {
  kind: "walk" | "named";
  from: Hex;
  to: Hex;
  cost: number;
  actionId?: ActionId;
  overlay: "walk" | "attack" | "support" | "hextype";
}

/** The action a click on `h` would trigger, given an already-collapsed action list. */
export function actionAt(actions: LegalAction[], h: Hex): LegalAction | null {
  return actions.find((a) => equals(a.to, h)) ?? null;
}

// --- Board ---

const BOARD_RADIUS = 4;
const CROWN = hex(0, 0);

export { CROWN };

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

// Trampoline pairs: [launch hex, landing hex] — stepping on launch teleports piece to landing
// Two symmetric trampolines, each with their own independent landing hex nearby
export const TRAMPOLINE_PAIRS: [Hex, Hex][] = [
  [hex(-3, 1), hex(0, 1)],
  [hex(3, -1), hex(0, -1)],
];

const TRAMPOLINE_SOURCES = new Map<string, Hex>(
  TRAMPOLINE_PAIRS.map(([src, dst]) => [key(src), dst])
);

export const TRAMPOLINE_LANDING_KEYS = new Set(TRAMPOLINE_PAIRS.map(([, dst]) => key(dst)));

const MANA_PICKUP_SPAWN_BASE = 0.25;
const MANA_PICKUP_SPAWN_INCREMENT = 0.25;

// All special hex keys — used to filter valid ManaPickup spawn locations
const SPECIAL_HEX_KEYS = new Set<string>([
  ...STONE_HEXES.map(key),
  key(CROWN),
  ...TRAMPOLINE_PAIRS.flatMap(([src, dst]) => [key(src), key(dst)]),
]);

function makeStones(): Set<string> {
  return new Set(STONE_HEXES.map(key));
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
  let state: GameState = {
    board: new Map(),
    stones,
    mana: [1, 1],
    maxMana: [1, 1],
    exhaustion: new Map(),
    guardedUntilTurn: new Map(),
    lockedUntilTurn: new Map(),
    inspiredThisTurn: new Set(),
    warDrumActive: new Set(),
    turn: 0,
    currentPlayer: 0,
    winner: null,
    manaPickup: null,
    manaPickupCooldown: 3,
    manaPickupDrought: 0,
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

// --- Legal actions ---

export function exhaustCost(base: number, exhausted: number): number {
  return base * (exhausted + 1);
}

/**
 * Legal actions for the piece on `from`, at most one per target hex.
 * Actions are tried in the order of the piece's `actions` list (walk last);
 * once an action claims a hex, later actions skip it.
 */
export function getLegalActions(state: GameState, from: Hex): LegalAction[] {
  const piece = pieceAt(state, from);
  if (!piece || piece.owner !== state.currentPlayer) return [];

  const def = PIECE_DEFS[piece.type];
  const actions: LegalAction[] = [];
  const claimed = new Set<string>();
  const claim = (list: LegalAction[]) => {
    for (const a of list) {
      const k = key(a.to);
      if (claimed.has(k)) continue;
      claimed.add(k);
      actions.push(a);
    }
  };

  for (const namedAction of def.actions) {
    claim(ACTION_TARGETS[namedAction.id](state, from, piece));
  }
  claim(walkActions(state, from, piece));

  return actions;
}

function walkActions(state: GameState, from: Hex, piece: Piece): LegalAction[] {
  if (isLocked(state, piece.id)) return [];

  const def = PIECE_DEFS[piece.type];
  const walkCost = isInspired(state, piece.id)
    ? 0
    : exhaustCost(def.walkCost, exhaustCount(state, piece.id));
  if (state.mana[state.currentPlayer] < walkCost) return [];

  const walkRange = state.warDrumActive.has(piece.id) ? def.walkRange + 1 : def.walkRange;
  const destinations =
    def.walkMotion === "straight"
      ? straightLineReachable(state, from, walkRange, piece).destinations
      : bfsReachable(state, from, walkRange, piece);

  return destinations.map((to) => ({
    kind: "walk",
    from,
    to,
    cost: walkCost,
    overlay: "walk",
  }));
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
      // CrownH blocks non-kings
      if (equals(n, CROWN) && piece.role !== "king") continue;
      const nKey = key(n);
      const newCost = c + 1;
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

  if (action.kind === "walk") {
    const exhausted = exhaustCount(state, piece.id);
    const walkCost = inspired ? 0 : exhaustCost(PIECE_DEFS[piece.type].walkCost, exhausted);
    if (state.mana[state.currentPlayer] < walkCost) return state;

    let next = inspired ? consumeInspiration(state, piece.id) : state;
    next = spendMana(next, walkCost);
    next = recordExhaustion(next, piece.id, "walk");
    next = removePiece(next, from);

    // Trampoline: forced jump to landing hex, kills any occupant there
    const trampolineDest = TRAMPOLINE_SOURCES.get(key(action.to));
    if (trampolineDest) {
      next = removePiece(next, trampolineDest);
      next = placePiece(next, trampolineDest, piece);
      next = checkRegicide(next);
      return next;
    }

    next = placePiece(next, action.to, piece);

    // ManaPickup: collect if landing on pickup hex
    if (next.manaPickup === key(action.to)) {
      const mana = [...next.mana] as [number, number];
      mana[piece.owner] = Math.min(next.maxMana[piece.owner], mana[piece.owner] + 3);
      next = { ...next, mana, manaPickup: null, manaPickupCooldown: 3, manaPickupDrought: 0 };
    }

    // Crown win: king reaches crown hex
    if (piece.role === "king" && equals(action.to, CROWN)) {
      next = { ...next, winner: piece.owner };
    }

    return next;
  }

  // Named action
  const actionId = action.actionId!;
  const actionDef = PIECE_DEFS[piece.type].actions.find((a) => a.id === actionId);
  if (!actionDef) return state;

  const exhausted = exhaustCount(state, piece.id);
  const namedActionCost = inspired ? 0 : exhaustCost(actionDef.cost, exhausted);
  if (state.mana[state.currentPlayer] < namedActionCost) return state;

  let next = inspired ? consumeInspiration(state, piece.id) : state;
  next = spendMana(next, namedActionCost);
  next = recordExhaustion(next, piece.id, actionId);

  // Resolve named action
  next = ACTION_HANDLERS[actionId](next, action, piece);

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

  let manaPickup = state.manaPickup;
  let manaPickupCooldown = state.manaPickupCooldown;
  let manaPickupDrought = state.manaPickupDrought;

  if (manaPickup === null) {
    if (manaPickupCooldown > 0) {
      manaPickupCooldown -= 1;
    } else {
      const spawnChance = MANA_PICKUP_SPAWN_BASE + MANA_PICKUP_SPAWN_INCREMENT * manaPickupDrought;
      if (Math.random() < spawnChance) {
        const spawnHex = randomEmptyNonSpecialHex({ ...state, mana, maxMana });
        if (spawnHex) {
          manaPickup = spawnHex;
          manaPickupDrought = 0;
        } else {
          manaPickupDrought += 1;
        }
      } else {
        manaPickupDrought += 1;
      }
    }
  }

  return {
    ...state,
    currentPlayer: next,
    turn,
    mana,
    maxMana,
    exhaustion: new Map(),
    inspiredThisTurn: new Set(),
    warDrumActive: new Set(),
    manaPickup,
    manaPickupCooldown,
    manaPickupDrought,
  };
}

function randomEmptyNonSpecialHex(state: GameState): string | null {
  const candidates = boardHexes().filter((h) => {
    const k = key(h);
    return !SPECIAL_HEX_KEYS.has(k) && !state.board.has(k);
  });
  if (candidates.length === 0) return null;
  return key(candidates[Math.floor(Math.random() * candidates.length)]);
}

export function hasAnyLegalAction(state: GameState): boolean {
  for (const [k, piece] of state.board) {
    if (piece.owner !== state.currentPlayer) continue;
    const [q, r] = k.split(",").map(Number);
    if (getLegalActions(state, { q, r }).length > 0) return true;
  }
  return false;
}
