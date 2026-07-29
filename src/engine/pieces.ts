export type PieceType = "pawn" | "scout" | "warden" | "king";
export type PlayerId = 0 | 1;

export interface Piece {
  id: string;
  type: PieceType;
  owner: PlayerId;
}

export const ENERGY_COSTS: Record<PieceType, { move: number; attack: number }> = {
  pawn:    { move: 1, attack: 1 },
  scout:   { move: 1, attack: 0 },
  warden:  { move: 2, attack: 2 },
  king:    { move: 3, attack: 0 },
};

export const MOVE_RANGE: Record<PieceType, number> = {
  pawn:   1,
  scout:  3,
  warden: 1,
  king:   1,
};

export const ATTACK_RANGE: Record<PieceType, number> = {
  pawn:   1,
  scout:  0,
  warden: 2,
  king:   0,
};
