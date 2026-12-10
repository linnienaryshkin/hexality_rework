import { Hex, hex, equals, key } from "./hex";
import {
  Piece,
  PieceType,
  PlayerId,
  PIECE_DEFS,
  KingType,
  HeroType,
  PawnType,
  HERO_TYPES,
} from "./pieces";
import { GameState, createMeta, emptyBoard, pieceAt } from "./state";
import { targetsOf } from "./actions";
import type { Aimed } from "./actions";
import { boardHexes, makeStones, SPECIAL_HEX_KEYS } from "./board";
import { endTurn as endTurnAction, place } from "./log";
import type { Action, PlayerAction } from "./log";
import { drain, enqueue, submit } from "./engine";

export interface LegalAction {
  from: Hex;
  to: Hex;
  cost: number;
  actionId: Aimed["id"];
  overlay: "walk" | "attack" | "support" | "hextype";
}

/** The action a click on `h` would trigger, given an already-collapsed action list. */
export function actionAt(actions: LegalAction[], h: Hex): LegalAction | null {
  return actions.find((a) => equals(a.to, h)) ?? null;
}

// --- Board ---

export { CROWN, boardHexes, isOnBoard, TRAMPOLINE_PAIRS, TRAMPOLINE_LANDING_KEYS } from "./board";
export { act, endTurn, read } from "./log";
export type { Action, PlayerAction } from "./log";
export { step, drain, replay, hasPending } from "./engine";
export type { StepResult } from "./engine";
export { exhaustCost } from "./state";
export { ACTIONS } from "./actions";

const MANA_PICKUP_SPAWN_BASE = 0.25;
const MANA_PICKUP_SPAWN_INCREMENT = 0.25;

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

/** Builds a new game. The army setup is the start of the log: one `place` Action per piece. */
export function createInitialState(): GameState {
  const [army0, army1] = buildArmies();
  const setup: Action[] = [];

  const draft = (army: ArmyResult, owner: PlayerId, positions: Hex[]) => {
    setup.push(place(makePiece(army.king, owner, 0), positions[0]));
    army.units.forEach((type, i) => {
      setup.push(place(makePiece(type, owner, i), positions[i + 1]));
    });
  };
  draft(army0, 0, PLAYER_0_POSITIONS);
  draft(army1, 1, PLAYER_1_POSITIONS);

  const empty: GameState = {
    board: emptyBoard(makeStones()),
    meta: createMeta(),
    log: [],
    processed: 0,
  };
  return enqueue(empty, ...setup);
}

// --- Legal actions ---

/**
 * Legal actions for the piece on `from`, at most one per target hex.
 * Actions are tried in the order of the piece's `actions` list (walk last);
 * once an action claims a hex, later actions skip it.
 */
export function getLegalActions(state: GameState, from: Hex): LegalAction[] {
  const piece = pieceAt(state.board, from);
  if (!piece || piece.owner !== state.meta.currentPlayer) return [];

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

  for (const id of def.actions) claim(targetsOf(state, from, piece, id));

  return actions;
}

// --- Player input ---

/**
 * Writes a player Action and processes it. Invalid or stale input returns the state
 * unchanged (nothing is written or paid). Follow-ups it causes are processed too;
 * use `submit` + `step` instead to play them one at a time (UI).
 */
export function applyAction(state: GameState, action: PlayerAction): GameState {
  return drain(submitAction(state, action));
}

/**
 * Writes a player Action and processes just that entry. Its follow-ups stay pending in the
 * log for `step`/`drain`. Returns `state` itself if the input was rejected.
 */
export function submitAction(state: GameState, action: PlayerAction): GameState {
  const prepared =
    action.id === "endTurn" && action.spawn === undefined ? withSpawnRoll(state, action) : action;
  return submit(state, prepared) ?? state;
}

/** Rolls the pickup spawn for an end turn (the only randomness; the hex goes into the log). */
function withSpawnRoll(state: GameState, action: PlayerAction): PlayerAction {
  const m = state.meta;
  if (action.id !== "endTurn" || state.board.pickup !== null || m.pickupCooldown > 0) return action;
  const chance = MANA_PICKUP_SPAWN_BASE + MANA_PICKUP_SPAWN_INCREMENT * m.pickupDrought;
  const spawn = Math.random() < chance ? randomEmptyNonSpecialHex(state) : null;
  return spawn ? endTurnAction(action.player, spawn) : action;
}

function randomEmptyNonSpecialHex(state: GameState): Hex | null {
  const candidates = boardHexes().filter((h) => {
    const k = key(h);
    return !SPECIAL_HEX_KEYS.has(k) && !state.board.pieces.has(k);
  });
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function hasAnyLegalAction(state: GameState): boolean {
  for (const [k, piece] of state.board.pieces) {
    if (piece.owner !== state.meta.currentPlayer) continue;
    const [q, r] = k.split(",").map(Number);
    if (getLegalActions(state, { q, r }).length > 0) return true;
  }
  return false;
}
