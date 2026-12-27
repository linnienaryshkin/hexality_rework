import {
  add,
  DIRECTIONS,
  distance,
  equals,
  hex,
  key,
  neighbors,
  range as hexRange,
  subtract,
} from "./hex";
import type { Hex } from "./hex";
import {
  blocksLos,
  cellAt,
  hasManaPickup,
  isOnMap,
  isPassable,
  isSpawnable,
  landingOf,
  manaAt,
  pieceAt,
} from "./hexes";
import { gameEnd, jump, manaCollect, pieceSpawn } from "./log";
import { PLAYER_ACTORS, GAME_ACTOR } from "./model";
import type {
  Actor,
  ActorId,
  AimedId,
  Board,
  BoardPiece,
  GameConfig,
  LogAction,
  Timestamp,
} from "./model";
import { PIECE_DEFS } from "./pieces";
import type { OverlayKind } from "./pieces";
import { PICKUP_COOLDOWN, PICKUP_MANA, PICKUP_SPAWN_BASE, PICKUP_SPAWN_INCREMENT } from "./rules";

/** Execution context injected into rules: never call `Date.now()` or `Math.random()` directly. */
export interface Context {
  config: GameConfig;
  now: Timestamp;
  rng: () => number;
}

export interface LegalAction {
  from: Hex;
  to: Hex;
  cost: number;
  actionId: AimedId;
  overlay: OverlayKind;
}

/** Cost of an action for a piece that has already taken `exhausted` actions this turn. */
export function exhaustCost(base: number, exhausted: number): number {
  return base * (exhausted + 1);
}

/** Mana cap for a player actor given the number of turns they have started. */
export function actorManaCap(actor: Actor, config: GameConfig): number {
  return Math.min(config.startMana + Math.max(0, actor.turns - 1), config.maxMana);
}

export function isPlayerActor(actor: ActorId): boolean {
  return PLAYER_ACTORS.includes(actor);
}

export function opponentOf(actor: ActorId): ActorId {
  return actor === PLAYER_ACTORS[0] ? PLAYER_ACTORS[1] : PLAYER_ACTORS[0];
}

// --- Line of Sight ---

export function hasLineOfSight(board: Board, from: Hex, to: Hex): boolean {
  const n = distance(from, to);
  if (n <= 1) return true;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const q = from.q + (to.q - from.q) * t;
    const r = from.r + (to.r - from.r) * t;
    const rounded = hexRound(q, r);
    if (equals(rounded, from) || equals(rounded, to)) continue;
    if (blocksLos(board, rounded)) return false;
    if (pieceAt(board, rounded)) return false;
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

export function bfsReachable(board: Board, from: Hex, maxSteps: number): Hex[] {
  const cost = new Map<string, number>();
  cost.set(key(from), 0);
  const queue: [number, Hex][] = [[0, from]];
  const result: Hex[] = [];

  while (queue.length > 0) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, current] = queue.shift()!;

    for (const n of neighbors(current)) {
      if (!isPassable(board, n)) continue;
      const nKey = key(n);
      const newCost = c + 1;
      if (newCost > maxSteps) continue;
      if ((cost.get(nKey) ?? Infinity) <= newCost) continue;
      if (pieceAt(board, n)) continue;
      cost.set(nKey, newCost);
      result.push(n);
      queue.push([newCost, n]);
    }
  }

  return result;
}

// --- Shared effects (pure) ---

export interface Outcome {
  board: Board;
  follow: LogAction[];
}

const ok = (board: Board, ...follow: LogAction[]): Outcome => ({ board, follow });

function putPiece(board: Board, piece: BoardPiece): Board {
  return { ...board, pieces: { ...board.pieces, [piece.id]: piece } };
}

function delPiece(board: Board, id: string): Board {
  if (!(id in board.pieces)) return board;
  const pieces = { ...board.pieces };
  delete pieces[id];
  return { ...board, pieces };
}

function putActor(board: Board, actor: Actor): Board {
  return { ...board, actors: { ...board.actors, [actor.id]: actor } };
}

/** Merge follow-ups; if a `gameEnd` occurs, keep only the first `gameEnd`. */
function mergeFollow(first: LogAction[], second: LogAction[]): LogAction[] {
  const combined = [...first, ...second];
  const end = combined.find((a) => a.id === "gameEnd");
  return end ? [end] : combined;
}

/** Removes the non-mana piece on `h`. A dead king or last piece triggers `gameEnd`. */
function killAt(board: Board, h: Hex): Outcome {
  const dead = pieceAt(board, h);
  if (!dead) return ok(board);
  const next = delPiece(board, dead.id);
  const winner = opponentOf(dead.owner);
  if (dead.type === "king") {
    return ok(next, gameEnd(winner, "regicide"));
  }
  const survivors = Object.values(next.pieces).some(
    (p) => p.type !== "mana" && p.owner === dead.owner
  );
  if (!survivors) {
    return ok(next, gameEnd(winner, "annihilation"));
  }
  return ok(next);
}

/** A king arriving on the Crown wins. */
function crownWin(board: Board, h: Hex): LogAction[] {
  const piece = pieceAt(board, h);
  if (piece?.type !== "king") return [];
  if (cellAt(board, h)?.type !== "crown") return [];
  return [gameEnd(piece.owner, "crown")];
}

/** What an arrival on `h` triggers: a trampoline jump or collecting a mana pickup. */
function onArrival(board: Board, h: Hex): LogAction[] {
  const piece = pieceAt(board, h);
  if (!piece) return [];
  const landing = landingOf(board, h);
  if (landing) return [jump(piece.id, h, landing)];
  const mana = manaAt(board, h);
  if (mana) return [manaCollect(mana.id, piece.owner)];
  return [];
}

/** Moves a non-mana piece from `from` to an empty passable hex `to`. */
function relocate(board: Board, from: Hex, to: Hex): Outcome | null {
  const piece = pieceAt(board, from);
  if (!piece || equals(from, to) || !isPassable(board, to)) return null;
  if (pieceAt(board, to)) return null;
  const moved = putPiece(board, { ...piece, hex: to });
  const win = crownWin(moved, to);
  if (win.length > 0) return { board: moved, follow: win };
  return { board: moved, follow: onArrival(moved, to) };
}

function then(first: Outcome, second: (b: Board) => Outcome | null): Outcome {
  const next = second(first.board);
  if (!next) return first;
  return { board: next.board, follow: mergeFollow(first.follow, next.follow) };
}

function swapPieces(board: Board, h1: Hex, h2: Hex): Outcome | null {
  const p1 = pieceAt(board, h1);
  const p2 = pieceAt(board, h2);
  if (!p1 || !p2 || p1.id === p2.id) return null;
  let next = putPiece(board, { ...p1, hex: h2 });
  next = putPiece(next, { ...p2, hex: h1 });
  const win = mergeFollow(crownWin(next, h2), crownWin(next, h1));
  if (win.length > 0) return { board: next, follow: win };
  return { board: next, follow: mergeFollow(onArrival(next, h2), onArrival(next, h1)) };
}

function advanceTurn(board: Board, ctx: Context): Outcome | null {
  const current = board.actorTurn;
  if (board.phase !== "playing" || !current || !isPlayerActor(current)) return null;

  const nextId = opponentOf(current);
  const nextActorExisting = board.actors[nextId];
  if (!nextActorExisting) return null;

  const pieces: Record<string, BoardPiece> = {};
  for (const [id, p] of Object.entries(board.pieces)) {
    pieces[id] = p.owner === current && p.exhausted !== 0 ? { ...p, exhausted: 0 } : p;
  }

  const turns = nextActorExisting.turns + 1;
  const nextActor: Actor = {
    ...nextActorExisting,
    turns,
    mana: actorManaCap({ ...nextActorExisting, turns }, ctx.config),
  };

  let nextBoard: Board = {
    ...board,
    pieces,
    actors: { ...board.actors, [nextId]: nextActor },
    actorTurn: nextId,
    turnDeadline: ctx.config.turnMs !== null ? ctx.now + ctx.config.turnMs : null,
  };

  const follow: LogAction[] = [];
  const sysActor = board.actors[GAME_ACTOR];
  if (sysActor?.spawner && !hasManaPickup(board)) {
    let { cooldown, drought } = sysActor.spawner;
    if (cooldown > 0) {
      cooldown -= 1;
    } else {
      const chance = PICKUP_SPAWN_BASE + PICKUP_SPAWN_INCREMENT * drought;
      const candidates = Object.values(board.hexes).filter(
        (c) => isSpawnable(board, c.hex) && !pieceAt(board, c.hex)
      );
      if (candidates.length > 0 && ctx.rng() < chance) {
        const idx = Math.min(candidates.length - 1, Math.floor(ctx.rng() * candidates.length));
        const chosen = candidates[idx];
        follow.push(
          pieceSpawn({
            id: `mana-${board.offset + 1}`,
            type: "mana",
            owner: GAME_ACTOR,
            hex: chosen.hex,
            exhausted: 0,
          })
        );
      } else {
        drought += 1;
      }
    }
    nextBoard = putActor(nextBoard, { ...sysActor, spawner: { cooldown, drought } });
  }

  return ok(nextBoard, ...follow);
}

// --- The action table ---

export type ActionId = LogAction["id"];
export type TargetFilter = "enemy-piece" | "ally-piece" | "any-piece" | "empty-hex";
export type Aimed = Extract<LogAction, { id: AimedId }>;

export interface ActionSpec<K extends ActionId> {
  label: string;
  cost?: number;
  range?: number;
  requiresLos?: boolean;
  overlay?: OverlayKind;
  target?: TargetFilter;
  reach?: boolean;
  accepts?: (board: Board, from: Hex, to: Hex) => boolean;
  run: (
    board: Board,
    by: ActorId,
    action: Extract<LogAction, { id: K }>,
    ctx: Context
  ) => Outcome | null;
}

function matchesFilter(board: Board, to: Hex, piece: BoardPiece, filter: TargetFilter): boolean {
  const occupant = pieceAt(board, to);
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

function isValidTarget(board: Board, piece: BoardPiece, a: Aimed): boolean {
  const spec = ACTIONS[a.id];
  if (equals(a.from, a.to) || !isOnMap(board, a.to)) return false;
  const maxRange = spec.range ?? 1;
  if (spec.reach) {
    if (!bfsReachable(board, a.from, maxRange).some((h) => equals(h, a.to))) return false;
  } else if (distance(a.from, a.to) > maxRange) {
    return false;
  }
  if (spec.requiresLos && !hasLineOfSight(board, a.from, a.to)) return false;
  if (spec.target && !matchesFilter(board, a.to, piece, spec.target)) return false;
  if (spec.accepts && !spec.accepts(board, a.from, a.to)) return false;
  return true;
}

/** Wraps an aimed action with ownership, turn, mana, exhaustion, and target validation. */
function paid(body: (b: Board, a: Aimed) => Outcome | null) {
  return (board: Board, by: ActorId, a: Aimed): Outcome | null => {
    if (board.phase !== "playing" || by !== board.actorTurn) return null;
    const actor = board.actors[by];
    const piece = pieceAt(board, a.from);
    if (!actor || !piece || piece.owner !== by) return null;
    if (!PIECE_DEFS[piece.type as keyof typeof PIECE_DEFS]?.actions.includes(a.id)) return null;
    const cost = exhaustCost(ACTIONS[a.id].cost ?? 0, piece.exhausted);
    if (actor.mana < cost) return null;
    if (!isValidTarget(board, piece, a)) return null;

    const out = body(board, a);
    if (!out) return null;

    const updatedActor: Actor = { ...actor, mana: actor.mana - cost };
    let nextBoard = putActor(out.board, updatedActor);
    const casterAfter = nextBoard.pieces[piece.id];
    if (casterAfter) {
      nextBoard = putPiece(nextBoard, { ...casterAfter, exhausted: casterAfter.exhausted + 1 });
    }
    return { ...out, board: nextBoard };
  };
}

const killTarget = paid((board, a) => (pieceAt(board, a.to) ? killAt(board, a.to) : null));

const pullHex = (board: Board, from: Hex, to: Hex): Hex | null => {
  const h = hexToward(to, from);
  if (!h || !isPassable(board, h) || pieceAt(board, h)) return null;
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
    run: paid((board, a) => relocate(board, a.from, a.to)),
  },
  melee: {
    label: "Melee",
    cost: 1,
    range: 1,
    requiresLos: false,
    overlay: "attack",
    target: "enemy-piece",
    run: killTarget,
  },
  shoot: {
    label: "Shoot",
    cost: 2,
    range: 2,
    requiresLos: true,
    overlay: "attack",
    target: "enemy-piece",
    run: killTarget,
  },
  pull: {
    label: "Pull",
    cost: 2,
    range: 3,
    requiresLos: true,
    overlay: "support",
    target: "any-piece",
    accepts: (board, from, to) => pullHex(board, from, to) !== null,
    run: paid((board, a) => {
      const dest = pieceAt(board, a.to) ? pullHex(board, a.from, a.to) : null;
      return dest ? relocate(board, a.to, dest) : null;
    }),
  },
  fly: {
    label: "Fly",
    cost: 1,
    range: 2,
    requiresLos: false,
    overlay: "walk",
    target: "empty-hex",
    accepts: (board, _from, to) => isPassable(board, to),
    run: paid((board, a) => (distance(a.from, a.to) <= 2 ? relocate(board, a.from, a.to) : null)),
  },
  strike: {
    label: "Strike",
    cost: 3,
    range: 3,
    requiresLos: true,
    overlay: "attack",
    target: "enemy-piece",
    run: paid((board, a) =>
      pieceAt(board, a.to) ? then(killAt(board, a.to), (b) => relocate(b, a.from, a.to)) : null
    ),
  },
  scare: {
    label: "Scare",
    cost: 2,
    range: 2,
    requiresLos: true,
    overlay: "attack",
    target: "enemy-piece",
    accepts: (_board, from, to) => straightDirection(from, to) !== null,
    run: paid((board, a) => {
      const dir = straightDirection(a.from, a.to);
      if (!pieceAt(board, a.to) || !dir) return null;
      const dest = add(a.to, dir);
      if (!isPassable(board, dest)) return killAt(board, a.to);
      if (pieceAt(board, dest)) {
        const first = killAt(board, a.to);
        const second = killAt(first.board, dest);
        return { board: second.board, follow: mergeFollow(first.follow, second.follow) };
      }
      return relocate(board, a.to, dest);
    }),
  },
  swap: {
    label: "Swap",
    cost: 3,
    range: 3,
    requiresLos: true,
    overlay: "support",
    target: "any-piece",
    run: paid((board, a) =>
      a.to2 && swapPartners(board, a.from, a.to).some((h) => equals(h, a.to2!))
        ? swapPieces(board, a.to, a.to2)
        : null
    ),
  },

  endTurn: {
    label: "End turn",
    run: (board, by, _a, ctx) => {
      if (board.phase !== "playing" || by !== board.actorTurn) return null;
      return advanceTurn(board, ctx);
    },
  },

  resign: {
    label: "Resign",
    run: (board, by) => {
      if (board.phase !== "playing" || !isPlayerActor(by)) return null;
      return ok(board, gameEnd(opponentOf(by), "resign"));
    },
  },

  timeout: {
    label: "Timeout",
    run: (board, by, a, ctx) => {
      if (by !== GAME_ACTOR || board.phase !== "playing" || a.actor !== board.actorTurn) {
        return null;
      }
      if (ctx.config.onTimeout === "forfeit") {
        return ok(board, gameEnd(opponentOf(a.actor), "timeout"));
      }
      return advanceTurn(board, ctx);
    },
  },

  cellSpawn: {
    label: "Cell spawn",
    run: (board, by, a) => {
      if (by !== GAME_ACTOR || board.phase !== "setup") return null;
      const k = key(a.cell.hex);
      if (k in board.hexes) return null;
      return ok({ ...board, hexes: { ...board.hexes, [k]: a.cell } });
    },
  },

  pieceSpawn: {
    label: "Piece spawn",
    run: (board, by, a) => {
      if (by !== GAME_ACTOR) return null;
      if (a.piece.id in board.pieces) return null;
      if (a.piece.type === "mana") {
        if (board.phase === "ended") return null;
        if (hasManaPickup(board)) return null;
        if (!isSpawnable(board, a.piece.hex) || pieceAt(board, a.piece.hex)) return null;
        let next = putPiece(board, a.piece);
        const sysActor = next.actors[GAME_ACTOR];
        if (sysActor?.spawner) {
          next = putActor(next, {
            ...sysActor,
            spawner: { ...sysActor.spawner, drought: 0 },
          });
        }
        return ok(next);
      }
      if (!isPassable(board, a.piece.hex) || pieceAt(board, a.piece.hex)) return null;
      return ok(putPiece(board, a.piece));
    },
  },

  jump: {
    label: "Jump",
    run: (board, by, a) => {
      if (by !== GAME_ACTOR || board.phase !== "playing") return null;
      const piece = board.pieces[a.pieceId];
      if (!piece || !equals(piece.hex, a.from)) return null;
      const kill = killAt(board, a.to);
      return then(kill, (b) => relocate(b, a.from, a.to));
    },
  },

  manaCollect: {
    label: "Mana collect",
    run: (board, by, a, ctx) => {
      if (by !== GAME_ACTOR || board.phase !== "playing") return null;
      const mana = board.pieces[a.pieceId];
      const collector = board.actors[a.actor];
      if (!mana || mana.type !== "mana" || !collector) return null;
      let next = delPiece(board, mana.id);
      const nextMana = Math.min(actorManaCap(collector, ctx.config), collector.mana + PICKUP_MANA);
      next = putActor(next, { ...collector, mana: nextMana });
      const sysActor = next.actors[GAME_ACTOR];
      if (sysActor) {
        next = putActor(next, {
          ...sysActor,
          spawner: { cooldown: PICKUP_COOLDOWN, drought: 0 },
        });
      }
      return ok(next);
    },
  },

  gameStart: {
    label: "Game start",
    run: (board, by, _a, ctx) => {
      if (by !== GAME_ACTOR || board.phase !== "setup") return null;
      const kings = new Set(
        Object.values(board.pieces)
          .filter((p) => p.type === "king")
          .map((p) => p.owner)
      );
      if (kings.size < PLAYER_ACTORS.length) return null;
      const actors: Record<ActorId, Actor> = {
        ...board.actors,
        [GAME_ACTOR]: {
          id: GAME_ACTOR,
          mana: 0,
          turns: 0,
          spawner: { cooldown: PICKUP_COOLDOWN, drought: 0 },
        },
        [PLAYER_ACTORS[0]]: {
          id: PLAYER_ACTORS[0],
          mana: ctx.config.startMana,
          turns: 1,
        },
        [PLAYER_ACTORS[1]]: {
          id: PLAYER_ACTORS[1],
          mana: ctx.config.startMana,
          turns: 0,
        },
      };
      return ok({
        ...board,
        phase: "playing",
        phaseComment: null,
        winner: null,
        actors,
        actorTurn: PLAYER_ACTORS[0],
        turnDeadline: ctx.config.turnMs !== null ? ctx.now + ctx.config.turnMs : null,
      });
    },
  },

  gameEnd: {
    label: "Game end",
    run: (board, by, a) => {
      if (by !== GAME_ACTOR || board.phase !== "playing") return null;
      return ok({
        ...board,
        phase: "ended",
        phaseComment: a.comment,
        winner: a.winner,
        actorTurn: null,
        turnDeadline: null,
      });
    },
  },
};

// --- Legal targets ---

export function targetsOf(
  board: Board,
  from: Hex,
  piece: BoardPiece,
  id: AimedId,
  _config: GameConfig
): LegalAction[] {
  if (board.phase !== "playing" || board.actorTurn !== piece.owner) return [];
  const actor = board.actors[piece.owner];
  if (!actor) return [];
  const spec = ACTIONS[id];
  const cost = exhaustCost(spec.cost ?? 0, piece.exhausted);
  if (cost > actor.mana) return [];

  const legal = (to: Hex): LegalAction => ({
    from,
    to,
    cost,
    actionId: id,
    overlay: spec.overlay ?? "attack",
  });

  const maxRange = spec.range ?? 1;
  if (spec.reach) return bfsReachable(board, from, maxRange).map(legal);

  const candidates = maxRange === 1 ? neighbors(from) : hexRange(from, maxRange);
  const targets = candidates
    .filter((to) => !equals(to, from) && isOnMap(board, to))
    .filter((to) => !spec.requiresLos || hasLineOfSight(board, from, to))
    .filter((to) => !spec.target || matchesFilter(board, to, piece, spec.target))
    .filter((to) => !spec.accepts || spec.accepts(board, from, to));
  if (id === "swap" && targets.length < 2) return [];
  return targets.map(legal);
}

/** The second pieces a Swap from `from` on `first` may exchange: in range 3 and in sight. */
export function swapPartners(board: Board, from: Hex, first: Hex): Hex[] {
  const spec = ACTIONS.swap;
  const caster = pieceAt(board, from);
  if (!caster) return [];
  return hexRange(from, spec.range ?? 1).filter(
    (h) =>
      !equals(h, from) &&
      !equals(h, first) &&
      isOnMap(board, h) &&
      hasLineOfSight(board, from, h) &&
      matchesFilter(board, h, caster, "any-piece")
  );
}

// --- Helpers ---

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

export function straightDirection(from: Hex, to: Hex): Hex | null {
  const d = distance(from, to);
  if (d === 0) return null;
  const diff = subtract(to, from);
  for (const dir of DIRECTIONS) {
    if (diff.q === dir.q * d && diff.r === dir.r * d) return dir;
  }
  return null;
}
