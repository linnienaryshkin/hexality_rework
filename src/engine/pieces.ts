import type { Aimed } from "./actions";

export type PlayerId = 0 | 1;

export type PieceType = "king" | "witch" | "ghost" | "assassin" | "soldier" | "archer";

export type KingType = "king";
export type HeroType = "witch" | "ghost" | "assassin";
export type PawnType = "soldier" | "archer";
export type UnitType = HeroType | PawnType;

export type PieceRole = "king" | "unit";
export type OverlayKind = "walk" | "attack" | "support" | "hextype";

export const HERO_TYPES: HeroType[] = ["witch", "ghost", "assassin"];
export const PAWN_TYPES: PawnType[] = ["soldier", "archer"];

export interface PieceDef {
  type: PieceType;
  role: PieceRole;
  /**
   * Actions in PRIORITY order. When a click on a hex could trigger more than one
   * action, the one earliest in this list is used. Walk is just another action and
   * is listed last.
   */
  actions: Aimed["id"][];
  armyCost: number;
  emoji: string;
  name: string;
}

export interface Piece {
  id: string;
  type: PieceType;
  role: PieceRole;
  owner: PlayerId;
}

export const KING_TYPES: KingType[] = ["king"];
export const UNIT_TYPES: UnitType[] = [...HERO_TYPES, ...PAWN_TYPES];

export const PIECE_DEFS: Record<PieceType, PieceDef> = {
  king: {
    type: "king",
    role: "king",
    actions: ["melee", "rally", "walk"],
    armyCost: 0,
    emoji: "🤴🏻",
    name: "King",
  },
  witch: {
    type: "witch",
    role: "unit",
    actions: ["melee", "swap", "walk"],
    armyCost: 3,
    emoji: "🧙",
    name: "Witch",
  },
  ghost: {
    type: "ghost",
    role: "unit",
    actions: ["scare", "walk"],
    armyCost: 3,
    emoji: "👻",
    name: "Ghost",
  },
  assassin: {
    type: "assassin",
    role: "unit",
    actions: ["melee", "strike", "walk"],
    armyCost: 3,
    emoji: "🥷",
    name: "Assassin",
  },
  soldier: {
    type: "soldier",
    role: "unit",
    actions: ["melee", "walk"],
    armyCost: 1,
    emoji: "⚔️",
    name: "Soldier",
  },
  archer: {
    type: "archer",
    role: "unit",
    actions: ["shoot", "walk"],
    armyCost: 2,
    emoji: "🏹",
    name: "Archer",
  },
};
