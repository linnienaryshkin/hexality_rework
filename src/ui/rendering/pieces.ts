import type { BoardPiece, BoardPieceType } from "@engine";

export interface PieceVisual {
  id: string;
  type: BoardPieceType;
  owner: string;
}

export function getPieceLabel(type: BoardPieceType): string {
  const labels: Record<BoardPieceType, string> = {
    mana: "M",
    king: "K",
    witch: "W",
    ghost: "G",
    assassin: "A",
    soldier: "S",
    archer: "R",
  };
  return labels[type] || "?";
}

export function getPieceDescription(type: BoardPieceType): string {
  const descriptions: Record<BoardPieceType, string> = {
    mana: "Mana Pickup",
    king: "King",
    witch: "Witch",
    ghost: "Ghost",
    assassin: "Assassin",
    soldier: "Soldier",
    archer: "Archer",
  };
  return descriptions[type] || "Unknown";
}

export function isManaPickup(piece: BoardPiece): boolean {
  return piece.type === "mana";
}

export function isPlayerPiece(piece: BoardPiece, playerId: "1" | "2"): boolean {
  return piece.owner === playerId;
}
