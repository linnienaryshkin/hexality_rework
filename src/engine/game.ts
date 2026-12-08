import { Hex, hex, equals, key } from "./hex";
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
import { GameState, pieceAt, placePiece, spendMana, recordExhaustion, exhaustCount } from "./state";
import { ACTION_TARGETS, planAction } from "./actions";
import { boardHexes, makeStones, SPECIAL_HEX_KEYS } from "./map";
import { resolveStack } from "./stack";
import type { Effect } from "./stack";

export type ActionKind = "action" | "end-turn";

export interface Action {
  kind: ActionKind;
  from?: Hex;
  to: Hex;
  actionId?: ActionId;
  to2?: Hex;
}

export interface LegalAction {
  from: Hex;
  to: Hex;
  cost: number;
  actionId: ActionId;
  overlay: "walk" | "attack" | "support" | "hextype";
}

/** The action a click on `h` would trigger, given an already-collapsed action list. */
export function actionAt(actions: LegalAction[], h: Hex): LegalAction | null {
  return actions.find((a) => equals(a.to, h)) ?? null;
}

// --- Board ---

export { CROWN, boardHexes, isOnBoard, TRAMPOLINE_PAIRS, TRAMPOLINE_LANDING_KEYS } from "./map";
export type { Effect } from "./stack";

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

export function createInitialState(): GameState {
  const stones = makeStones();
  let state: GameState = {
    board: new Map(),
    stones,
    mana: [1, 1],
    maxMana: [1, 1],
    exhaustion: new Map(),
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

  for (const actionDef of def.actions) {
    claim(ACTION_TARGETS[actionDef.id](state, from, piece));
  }

  return actions;
}

// --- Apply action ---

export function applyAction(state: GameState, action: Action): GameState {
  return applyActionWithEvents(state, action).state;
}

/**
 * Like applyAction, but also returns the effects the Action Stack applied, in order
 * (e.g. for the UI to animate a chain). Invalid actions return the state unchanged
 * and spend nothing.
 */
export function applyActionWithEvents(
  state: GameState,
  action: Action
): { state: GameState; events: Effect[] } {
  if (action.kind === "end-turn") return { state: endTurn(state), events: [] };

  const from = action.from!;
  const piece = pieceAt(state, from);
  if (!piece) return { state, events: [] };

  const actionId = action.actionId!;
  const actionDef = PIECE_DEFS[piece.type].actions.find((a) => a.id === actionId);
  if (!actionDef) return { state, events: [] };

  const cost = exhaustCost(actionDef.cost, exhaustCount(state, piece.id));
  if (state.mana[state.currentPlayer] < cost) return { state, events: [] };

  const effects = planAction(state, action, piece);
  if (!effects) return { state, events: [] };

  let next = spendMana(state, cost);
  next = recordExhaustion(next, piece.id, actionId);
  return resolveStack(next, effects);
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
