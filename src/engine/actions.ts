import {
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
import type { Hex } from "./hex";
import { CROWN, TRAMPOLINE_SOURCES, isOnBoard } from "./board";
import { jump, manaCollect, manaSpawn } from "./log";
import { MAX_MANA, PICKUP_COOLDOWN, PICKUP_MANA } from "./rules";
import type { Action, PlayerAction } from "./log";
import { PIECE_DEFS } from "./pieces";
import type { OverlayKind, Piece, PlayerId } from "./pieces";
import { exhaustCost, exhaustCount, findPiece, pieceAt, placePiece, removePiece } from "./state";
import type { GameState } from "./state";
import type { LegalAction } from "./game";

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
    if (state.board.stones.has(key(rounded))) return false;
    if (state.board.pieces.has(key(rounded))) return false;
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
      if (state.board.stones.has(key(n))) continue;
      const nKey = key(n);
      const newCost = c + 1;
      if (newCost > maxSteps) continue;
      if ((cost.get(nKey) ?? Infinity) <= newCost) continue;
      if (state.board.pieces.has(nKey)) continue;
      cost.set(nKey, newCost);
      result.push(n);
      queue.push([newCost, n]);
    }
  }

  return result;
}

// --- Shared effects (pure) ---

/** What running an Action produces: the new state and follow-up Actions for the log. */
export interface Outcome {
  state: GameState;
  follow: Action[];
}

const ok = (state: GameState, ...follow: Action[]): Outcome => ({ state, follow });

/** Removes the piece on `h`. A dead king ends the game (first win counts). */
function killAt(s: GameState, h: Hex): GameState {
  const dead = pieceAt(s.board, h);
  if (!dead) return s;
  const next: GameState = { ...s, board: removePiece(s.board, h) };
  if (s.meta.winner !== null) return next;
  const winner = (1 - dead.owner) as PlayerId;
  if (dead.role === "king") {
    return { ...next, meta: { ...next.meta, winner, winReason: "regicide" } };
  }
  // Annihilation: the owner has no pieces left (only reachable on boards without a king).
  const survivors = [...next.board.pieces.values()].some((p) => p.owner === dead.owner);
  if (!survivors) {
    return { ...next, meta: { ...next.meta, winner, winReason: "annihilation" } };
  }
  return next;
}

/** A king that stands on the Crown wins. */
function crownWin(s: GameState, h: Hex): GameState {
  const piece = pieceAt(s.board, h);
  if (piece?.role !== "king" || !equals(h, CROWN) || s.meta.winner !== null) return s;
  return { ...s, meta: { ...s.meta, winner: piece.owner, winReason: "crown" } };
}

/** What an arrival on `h` triggers: a trampoline jump, or collecting the mana pickup. */
function onArrival(s: GameState, h: Hex): Action[] {
  const piece = pieceAt(s.board, h);
  if (!piece) return [];
  const landing = TRAMPOLINE_SOURCES.get(key(h));
  if (landing) return [jump(piece.id, h, landing)];
  if (s.board.pickup === key(h)) return [manaCollect(h, piece.owner)];
  return [];
}

/** Moves a piece to an empty hex; null if blocked. */
function relocate(s: GameState, from: Hex, to: Hex): Outcome | null {
  const piece = pieceAt(s.board, from);
  if (!piece || equals(from, to) || !isOnBoard(to)) return null;
  if (s.board.pieces.has(key(to)) || s.board.stones.has(key(to))) return null;
  const moved = crownWin({ ...s, board: placePiece(removePiece(s.board, from), to, piece) }, to);
  return ok(moved, ...onArrival(moved, to));
}

/** Runs `second` on the result of `first`, merging follow-ups. Keeps `first` if `second` fails. */
function then(first: Outcome, second: (st: GameState) => Outcome | null): Outcome {
  const next = second(first.state);
  return next ? { state: next.state, follow: [...first.follow, ...next.follow] } : first;
}

function swapPieces(s: GameState, h1: Hex, h2: Hex): Outcome | null {
  const p1 = pieceAt(s.board, h1);
  const p2 = pieceAt(s.board, h2);
  if (!p1 || !p2 || p1.id === p2.id) return null;
  const cleared = removePiece(removePiece(s.board, h1), h2);
  let next: GameState = { ...s, board: placePiece(placePiece(cleared, h2, p1), h1, p2) };
  next = crownWin(crownWin(next, h2), h1);
  return ok(next, ...onArrival(next, h2), ...onArrival(next, h1));
}

// --- The action table ---

/** Every action: what a piece can do, plus the engine's own (end turn, jump, ...). */
export type ActionId = Action["id"];

/** Who an action can target. */
export type TargetFilter = "enemy-piece" | "ally-piece" | "any-piece" | "empty-hex";

/** An action aimed by a player: it has a caster on `from` and a target hex. */
export type Aimed = Extract<PlayerAction, { from: Hex }>;

/**
 * One entry per Action id: everything about it in one place. Player-aimed actions also carry
 * their rules (cost, range, line of sight, ...), used both to list legal moves and to pay for
 * them. `run` validates, changes board/meta and returns follow-up Actions; null means the
 * Action is stale or invalid and is skipped.
 */
export interface ActionSpec<K extends ActionId> {
  label: string;
  /** Mana cost before exhaustion; present only for actions a piece can take. */
  cost?: number;
  range?: number;
  requiresLos?: boolean;
  overlay?: OverlayKind;
  target?: TargetFilter;
  /** Target hexes are found by walking around obstacles (up to `range` steps). */
  reach?: boolean;
  /** Extra per-target legality check. */
  accepts?: (state: GameState, from: Hex, to: Hex) => boolean;
  run: (state: GameState, action: Extract<Action, { id: K }>) => Outcome | null;
}

/** Wraps a piece action body with the shared rules: owner, known action, mana, exhaustion. */
function paid(body: (s: GameState, a: Aimed) => Outcome | null) {
  return (s: GameState, a: Aimed): Outcome | null => {
    const piece = pieceAt(s.board, a.from);
    if (!s.meta.started || !piece || piece.owner !== s.meta.currentPlayer) return null;
    if (s.meta.winner !== null) return null;
    if (!PIECE_DEFS[piece.type].actions.includes(a.id)) return null;
    const cost = exhaustCost(ACTIONS[a.id].cost ?? 0, exhaustCount(s, piece.id));
    if (s.meta.mana[s.meta.currentPlayer] < cost) return null;

    const out = body(s, a);
    if (!out) return null;

    const mana = [...out.state.meta.mana] as [number, number];
    mana[s.meta.currentPlayer] -= cost;
    const exhaustion = new Map(out.state.meta.exhaustion);
    const k = `${piece.id}:${a.id}`;
    exhaustion.set(k, (exhaustion.get(k) ?? 0) + 1);
    return { ...out, state: { ...out.state, meta: { ...out.state.meta, mana, exhaustion } } };
  };
}

const kill = paid((s, a) => (pieceAt(s.board, a.to) ? ok(killAt(s, a.to)) : null));

const pullHex = (s: GameState, from: Hex, to: Hex): Hex | null => {
  const h = hexToward(to, from);
  if (!h || !isOnBoard(h) || s.board.stones.has(key(h)) || s.board.pieces.has(key(h))) return null;
  return h;
};

export const ACTIONS: { [K in ActionId]: ActionSpec<K> } = {
  walk: {
    label: "Walk",
    cost: 1,
    range: 1,
    requiresLos: false,
    overlay: "walk",
    target: "empty-hex",
    reach: true,
    run: paid((s, a) => relocate(s, a.from, a.to)),
  },
  melee: {
    label: "Melee",
    cost: 1,
    range: 1,
    requiresLos: false,
    overlay: "attack",
    target: "enemy-piece",
    run: kill,
  },
  shoot: {
    label: "Shoot",
    cost: 2,
    range: 2,
    requiresLos: true,
    overlay: "attack",
    target: "enemy-piece",
    run: kill,
  },
  /** Pull another piece one hex toward the caster. */
  pull: {
    label: "Pull",
    cost: 2,
    range: 3,
    requiresLos: true,
    overlay: "support",
    target: "any-piece",
    accepts: (s, from, to) => pullHex(s, from, to) !== null,
    run: paid((s, a) => {
      const pull = pieceAt(s.board, a.to) ? pullHex(s, a.from, a.to) : null;
      return pull ? relocate(s, a.to, pull) : null;
    }),
  },
  /** Like walk, but 2 hexes and over pieces and stones (only the landing hex must be free). */
  fly: {
    label: "Fly",
    cost: 1,
    range: 2,
    requiresLos: false,
    overlay: "walk",
    target: "empty-hex",
    accepts: (s, _from, to) => !s.board.stones.has(key(to)),
    run: paid((s, a) => (distance(a.from, a.to) <= 2 ? relocate(s, a.from, a.to) : null)),
  },
  /** The caster teleports onto the target hex and kills what is there. */
  strike: {
    label: "Strike",
    cost: 3,
    range: 3,
    requiresLos: true,
    overlay: "attack",
    target: "enemy-piece",
    run: paid((s, a) =>
      pieceAt(s.board, a.to) ? then(ok(killAt(s, a.to)), (st) => relocate(st, a.from, a.to)) : null
    ),
  },
  /** The target flees one hex directly away; crushed by an edge, a stone, or another piece. */
  scare: {
    label: "Scare",
    cost: 2,
    range: 2,
    requiresLos: true,
    overlay: "attack",
    target: "enemy-piece",
    accepts: (_s, from, to) => straightDirection(from, to) !== null,
    run: paid((s, a) => {
      const dir = straightDirection(a.from, a.to);
      if (!pieceAt(s.board, a.to) || !dir) return null;
      const dest = add(a.to, dir);
      if (!isOnBoard(dest) || s.board.stones.has(key(dest))) return ok(killAt(s, a.to));
      if (pieceAt(s.board, dest)) return ok(killAt(killAt(s, a.to), dest));
      return relocate(s, a.to, dest);
    }),
  },
  /** Exchange two pieces: `to` and `to2`. */
  swap: {
    label: "Swap",
    cost: 3,
    range: 3,
    requiresLos: true,
    overlay: "support",
    target: "any-piece",
    run: paid((s, a) =>
      a.to2 && swapPartners(s, a.from, a.to).some((h) => equals(h, a.to2!))
        ? swapPieces(s, a.to, a.to2)
        : null
    ),
  },

  // Engine actions
  endTurn: {
    label: "End turn",
    run: (s, a) => {
      if (!s.meta.started || a.player !== s.meta.currentPlayer) return null;
      const m = s.meta;
      const next: PlayerId = m.currentPlayer === 0 ? 1 : 0;
      const maxMana = [...m.maxMana] as [number, number];
      maxMana[next] = Math.min(MAX_MANA, maxMana[next] + 1);
      const mana = [...m.mana] as [number, number];
      mana[next] = maxMana[next];
      let { pickupCooldown, pickupDrought } = m;
      const follow: Action[] = [];
      if (s.board.pickup === null) {
        if (pickupCooldown > 0) pickupCooldown -= 1;
        else if (a.spawn) follow.push(manaSpawn(a.spawn));
        else pickupDrought += 1;
      }
      const meta = {
        ...m,
        currentPlayer: next,
        turn: m.turn + 1,
        mana,
        maxMana,
        exhaustion: new Map<string, number>(),
        pickupCooldown,
        pickupDrought,
      };
      return ok({ ...s, meta }, ...follow);
    },
  },

  pieceSpawn: {
    label: "Piece spawn",
    run: (s, a) => {
      const k = key(a.hex);
      if (s.board.pieces.has(k) || s.board.stones.has(k) || findPiece(s.board, a.piece.id)) {
        return null;
      }
      return ok({ ...s, board: placePiece(s.board, a.hex, a.piece) });
    },
  },
  manaSpawn: {
    label: "Mana spawn",
    run: (s, a) => {
      const k = key(a.hex);
      if (s.board.pickup !== null || s.board.pieces.has(k) || s.board.stones.has(k)) return null;
      return ok({
        ...s,
        board: { ...s.board, pickup: k },
        meta: { ...s.meta, pickupDrought: 0 },
      });
    },
  },
  manaCollect: {
    label: "Mana collect",
    run: (s, a) => {
      if (s.board.pickup !== key(a.hex)) return null;
      const mana = [...s.meta.mana] as [number, number];
      mana[a.owner] = Math.min(s.meta.maxMana[a.owner], mana[a.owner] + PICKUP_MANA);
      return ok({
        ...s,
        board: { ...s.board, pickup: null },
        meta: { ...s.meta, mana, pickupCooldown: PICKUP_COOLDOWN, pickupDrought: 0 },
      });
    },
  },
  /** Trampoline: kills whoever is on the landing hex, then relocates. */
  jump: {
    label: "Jump",
    run: (s, a) => {
      const piece = pieceAt(s.board, a.from);
      if (!piece || piece.id !== a.pieceId) return null;
      return then(ok(killAt(s, a.to)), (st) => relocate(st, a.from, a.to));
    },
  },

  /** Ends the setup. Only valid once, and only when both armies have their king on the board. */
  gameStart: {
    label: "Game start",
    run: (s) => {
      const kings = new Set(
        [...s.board.pieces.values()].filter((p) => p.role === "king").map((p) => p.owner)
      );
      if (s.meta.started || kings.size < 2) return null;
      return ok({ ...s, meta: { ...s.meta, started: true } });
    },
  },
  /** Ends the game. Written by `step` right after a winner is set; valid once. */
  gameEnd: {
    label: "Game end",
    run: (s, a) => {
      if (s.meta.ended || s.meta.winner !== a.winner) return null;
      return ok({ ...s, meta: { ...s.meta, ended: true } });
    },
  },
};

// --- Legal targets ---

function matchesFilter(state: GameState, to: Hex, piece: Piece, filter: TargetFilter): boolean {
  const occupant = pieceAt(state.board, to);
  switch (filter) {
    case "enemy-piece":
      return !!occupant && occupant.owner !== piece.owner;
    case "ally-piece":
      return !!occupant && occupant.owner === piece.owner && occupant.id !== piece.id;
    case "any-piece":
      return !!occupant && occupant.id !== piece.id;
    case "empty-hex":
      return !occupant;
  }
}

/** Legal targets of one action for the piece on `from`, with the cost it would pay now. */
export function targetsOf(
  state: GameState,
  from: Hex,
  piece: Piece,
  id: Aimed["id"]
): LegalAction[] {
  const spec = ACTIONS[id];
  const cost = exhaustCost(spec.cost ?? 0, exhaustCount(state, piece.id));
  if (cost > state.meta.mana[state.meta.currentPlayer]) return [];
  const legal = (to: Hex): LegalAction => ({
    from,
    to,
    cost,
    actionId: id,
    overlay: spec.overlay ?? "attack",
  });

  const range = spec.range ?? 1;
  if (spec.reach) return bfsReachable(state, from, range).map(legal);

  const candidates = range === 1 ? neighbors(from) : hexRange(from, range);
  const targets = candidates
    .filter((to) => !equals(to, from) && isOnBoard(to))
    .filter((to) => !spec.requiresLos || hasLineOfSight(state, from, to))
    .filter((to) => !spec.target || matchesFilter(state, to, piece, spec.target))
    .filter((to) => !spec.accepts || spec.accepts(state, from, to));
  // Swap exchanges two pieces, so it is only offered when two are in range.
  if (id === "swap" && targets.length < 2) return [];
  return targets.map(legal);
}

/** The second pieces a Swap from `from` on `first` may exchange: in range 3 and in sight. */
export function swapPartners(state: GameState, from: Hex, first: Hex): Hex[] {
  const spec = ACTIONS.swap;
  const caster = pieceAt(state.board, from);
  if (!caster) return [];
  return hexRange(from, spec.range ?? 1).filter(
    (h) =>
      !equals(h, from) &&
      !equals(h, first) &&
      isOnBoard(h) &&
      hasLineOfSight(state, from, h) &&
      matchesFilter(state, h, caster, "any-piece")
  );
}

// --- Helpers ---

/** The neighbor of `from` that is closest to `toward` (exact for straight lines). */
export function hexToward(from: Hex, toward: Hex): Hex | null {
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
