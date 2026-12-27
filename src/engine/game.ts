import { equals, key } from "./hex";
import type { Hex } from "./hex";
import { pieceAt } from "./hexes";
import { PIECE_DEFS } from "./pieces";
import { START_HEXES, makeBoardPiece, randomArmy } from "./army";
import type { Army } from "./army";
import { ACTIONS, actorManaCap, exhaustCost, swapPartners, targetsOf } from "./actions";
import type { Context, LegalAction } from "./actions";
import {
  CROWN,
  TRAMPOLINE_LANDING_KEYS,
  TRAMPOLINE_PAIRS,
  boardHexes,
  isOnBoard,
  standardMap,
} from "./board";
import { write, writeAll } from "./engine";
import type { WriteResult } from "./engine";
import { applyEntry, applyOp, diffBoards, fold } from "./fold";
import {
  act,
  asWrite,
  cellSpawn,
  endTurn,
  gameEnd,
  gameStart,
  jump,
  manaCollect,
  pieceSpawn,
  resign,
  timeout,
} from "./log";
import { DEFAULT_CONFIG, EMPTY_BOARD, HEX_TYPES, PLAYER_ACTORS, GAME_ACTOR } from "./model";
import type { Board, GameConfig, LogEntry, Write } from "./model";
import { GRACE_MS, MAX_MANA, TURN_TIME_MS } from "./rules";

export type { Context, LegalAction, WriteResult };

export {
  ACTIONS,
  CROWN,
  DEFAULT_CONFIG,
  EMPTY_BOARD,
  GRACE_MS,
  HEX_TYPES,
  MAX_MANA,
  PLAYER_ACTORS,
  GAME_ACTOR,
  TRAMPOLINE_LANDING_KEYS,
  TRAMPOLINE_PAIRS,
  TURN_TIME_MS,
  act,
  actorManaCap,
  applyEntry,
  applyOp,
  asWrite,
  boardHexes,
  cellSpawn,
  diffBoards,
  endTurn,
  exhaustCost,
  fold,
  gameEnd,
  gameStart,
  isOnBoard,
  jump,
  manaCollect,
  pieceSpawn,
  resign,
  standardMap,
  swapPartners,
  timeout,
  write,
  writeAll,
};

export {
  cellAt,
  hasManaPickup,
  isOnMap,
  isPassable,
  isSpawnable,
  landingOf,
  manaAt,
  pieceAt,
} from "./hexes";

/** The action a click on `h` would trigger, given an already-collapsed action list. */
export function actionAt(actions: LegalAction[], h: Hex): LegalAction | null {
  return actions.find((a) => equals(a.to, h)) ?? null;
}

/**
 * Produces the initial `Write[]` for a standard game: `cellSpawn` for the map,
 * `pieceSpawn` for kings then alternating army units, and `gameStart`.
 */
export function setup(ctx: Context): Write[] {
  const writes: Write[] = standardMap().map((cell) => asWrite(GAME_ACTOR, cellSpawn(cell)));
  const armies: Army[] = [randomArmy(ctx.rng), randomArmy(ctx.rng)];

  for (let i = 0; i < PLAYER_ACTORS.length; i++) {
    const owner = PLAYER_ACTORS[i];
    writes.push(
      asWrite(GAME_ACTOR, pieceSpawn(makeBoardPiece("king", owner, 0, START_HEXES[owner][0])))
    );
  }

  const most = Math.max(armies[0].units.length, armies[1].units.length);
  for (let u = 0; u < most; u++) {
    for (const owner of PLAYER_ACTORS) {
      const idx = owner === PLAYER_ACTORS[0] ? 0 : 1;
      const type = armies[idx].units[u];
      if (type) {
        writes.push(
          asWrite(GAME_ACTOR, pieceSpawn(makeBoardPiece(type, owner, u, START_HEXES[owner][u + 1])))
        );
      }
    }
  }

  writes.push(asWrite(GAME_ACTOR, gameStart()));
  return writes;
}

/** Convenience: creates a started game (`board` + `entries`) from `EMPTY_BOARD`. */
export function createGame(ctx: Context): WriteResult {
  return writeAll(EMPTY_BOARD, setup(ctx), ctx);
}

/**
 * Legal actions for the piece on `from`, at most one per target hex.
 * Actions are tried in the order of the piece's `actions` list (walk last).
 */
export function getLegalActions(board: Board, from: Hex, config: GameConfig): LegalAction[] {
  if (board.phase !== "playing") return [];
  const piece = pieceAt(board, from);
  if (!piece || piece.owner !== board.actorTurn) return [];

  const def = PIECE_DEFS[piece.type as keyof typeof PIECE_DEFS];
  if (!def) return [];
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

  for (const id of def.actions) claim(targetsOf(board, from, piece, id, config));

  return actions;
}

export function hasAnyLegalAction(board: Board, config: GameConfig): boolean {
  if (board.phase !== "playing" || !board.actorTurn) return false;
  for (const piece of Object.values(board.pieces)) {
    if (piece.type === "mana" || piece.owner !== board.actorTurn) continue;
    if (getLegalActions(board, piece.hex, config).length > 0) return true;
  }
  return false;
}

export type { Board, GameConfig, LogEntry, Write };
