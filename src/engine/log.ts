import type { Hex } from "./hex";
import type { Piece, PlayerId } from "./pieces";
import type { WinReason } from "./state";

/**
 * Everything that happens is an Action: an id plus its arguments. The log is a plain
 * list of them with two operations, `write` (append) and `read` (by offset). The engine
 * (engine.ts) processes entries in offset order; each id has a callback in ACTIONS (actions.ts)
 * that changes the board and/or meta and may write follow-up Actions.
 * See docs/GAMEDESIGN.md#action-log.
 */
/** Ids of the actions a player aims at a hex with a piece. */
type AimedId = "rally" | "melee" | "swap" | "scare" | "strike" | "shoot" | "walk" | "fly";

type Targeted = AimedId extends infer K
  ? K extends AimedId
    ? { id: K; from: Hex; to: Hex; to2?: Hex }
    : never
  : never;

/** Actions a player (or the AI) may write. */
export type PlayerAction = Targeted | { id: "endTurn"; player: PlayerId; spawn?: Hex };

type ActionBody =
  | PlayerAction
  | { id: "pieceSpawn"; piece: Piece; hex: Hex }
  /** Trampoline jump; whoever stands on the landing hex dies. */
  | { id: "jump"; pieceId: string; from: Hex; to: Hex }
  | { id: "manaSpawn"; hex: Hex }
  | { id: "manaCollect"; hex: Hex; owner: PlayerId }
  /** The setup is over: all armies have spawned and play begins. */
  | { id: "gameStart" }
  /** Written by the engine when a king dies or reaches the Crown; the last Action processed. */
  | { id: "gameEnd"; winner: PlayerId; reason: WinReason };

/** Every Action in the log carries the time (ms since epoch) at which it was written. */
export type Action = ActionBody & { at?: number };

export type ActionOf<K extends Action["id"]> = Extract<Action, { id: K }>;

/** Append to the back of the log, stamping each Action with the time it is written. */
export function write(log: readonly Action[], ...actions: Action[]): Action[] {
  const now = Date.now();
  return [...log, ...actions.map((a) => ({ ...a, at: a.at ?? now }))];
}

/** The entry at `offset`, if any. */
export function read(log: readonly Action[], offset: number): Action | undefined {
  return log[offset];
}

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
export const pieceSpawn = (piece: Piece, hex: Hex): Action => ({ id: "pieceSpawn", piece, hex });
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
export const gameStart = (): Action => ({ id: "gameStart" });
export const gameEnd = (winner: PlayerId, reason: WinReason): Action => ({
  id: "gameEnd",
  winner,
  reason,
});
