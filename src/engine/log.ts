import type { Hex } from "./hex";
import type { Piece, PlayerId } from "./pieces";

/**
 * Everything that happens is an Action: an id plus its arguments. The log is a plain
 * list of them with two operations, `write` (append) and `read` (by offset). The engine
 * (engine.ts) processes entries in offset order; each id has a callback in handlers.ts
 * that changes the board and/or meta and may write follow-up Actions.
 * See docs/GAMEDESIGN.md#action-log.
 */
/** Ids of the actions a player aims at a hex with a piece. */
type AimedId = "rally" | "melee" | "swap" | "scare" | "strike" | "shoot" | "walk";

type Targeted = AimedId extends infer K
  ? K extends AimedId
    ? { id: K; from: Hex; to: Hex; to2?: Hex }
    : never
  : never;

/** Actions a player (or the AI) may write. */
export type PlayerAction = Targeted | { id: "endTurn"; player: PlayerId; spawn?: Hex };

export type Action =
  | PlayerAction
  | { id: "place"; piece: Piece; hex: Hex }
  /** Trampoline jump; whoever stands on the landing hex dies. */
  | { id: "jump"; pieceId: string; from: Hex; to: Hex }
  | { id: "manaSpawn"; hex: Hex }
  | { id: "manaCollect"; hex: Hex; owner: PlayerId };

export type ActionOf<K extends Action["id"]> = Extract<Action, { id: K }>;

/** Append to the back of the log. */
export function write(log: readonly Action[], ...actions: Action[]): Action[] {
  return [...log, ...actions];
}

/** The entry at `offset`, if any. */
export function read(log: readonly Action[], offset: number): Action | undefined {
  return log[offset];
}

/** Hard cap on actions processed per `drain`, guarding against trampoline loops. */
export const MAX_QUEUE_ACTIONS = 100;
export const PICKUP_MANA = 3;
export const PICKUP_COOLDOWN = 3;

export const act = (id: AimedId, from: Hex, to: Hex, to2?: Hex): PlayerAction => ({
  id,
  from,
  to,
  ...(to2 ? { to2 } : {}),
});
/** `spawn` is the hex for a new mana pickup, chosen by the caller so the log is deterministic. */
export const endTurn = (player: PlayerId, spawn?: Hex): PlayerAction => ({
  id: "endTurn",
  player,
  ...(spawn ? { spawn } : {}),
});
export const place = (piece: Piece, hex: Hex): Action => ({ id: "place", piece, hex });
export const jump = (pieceId: string, from: Hex, to: Hex): Action => ({
  id: "jump",
  pieceId,
  from,
  to,
});
export const manaSpawn = (hex: Hex): Action => ({ id: "manaSpawn", hex });
export const manaCollect = (hex: Hex, owner: PlayerId): Action => ({
  id: "manaCollect",
  hex,
  owner,
});
