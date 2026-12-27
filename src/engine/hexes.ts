import { equals, key } from "./hex";
import type { Hex } from "./hex";
import { HEX_TYPES } from "./model";
import type { Board, BoardPiece, Cell } from "./model";

export function cellAt(board: Board, h: Hex): Cell | undefined {
  return board.hexes[key(h)];
}

export function isOnMap(board: Board, h: Hex): boolean {
  return cellAt(board, h) !== undefined;
}

export function isPassable(board: Board, h: Hex): boolean {
  const cell = cellAt(board, h);
  return cell !== undefined && HEX_TYPES[cell.type].passable;
}

export function blocksLos(board: Board, h: Hex): boolean {
  const cell = cellAt(board, h);
  return cell === undefined || HEX_TYPES[cell.type].blocksLos;
}

export function isSpawnable(board: Board, h: Hex): boolean {
  const cell = cellAt(board, h);
  return cell !== undefined && HEX_TYPES[cell.type].spawnable;
}

export function landingOf(board: Board, h: Hex): Hex | null {
  const cell = cellAt(board, h);
  return cell?.type === "trampoline" && cell.to ? cell.to : null;
}

/** The non-mana piece standing on `h`, if any. */
export function pieceAt(board: Board, h: Hex): BoardPiece | undefined {
  for (const p of Object.values(board.pieces)) {
    if (p.type !== "mana" && equals(p.hex, h)) return p;
  }
  return undefined;
}

/** The mana pickup standing on `h`, if any. */
export function manaAt(board: Board, h: Hex): BoardPiece | undefined {
  for (const p of Object.values(board.pieces)) {
    if (p.type === "mana" && equals(p.hex, h)) return p;
  }
  return undefined;
}

/** True if any mana pickup is currently on the board. */
export function hasManaPickup(board: Board): boolean {
  for (const p of Object.values(board.pieces)) {
    if (p.type === "mana") return true;
  }
  return false;
}
