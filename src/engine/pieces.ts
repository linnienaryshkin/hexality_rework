export type PlayerId = 0 | 1;

export type PieceType = "king" | "witch" | "jailer" | "assassin" | "soldier" | "archer";

export type KingType = "king";
export type HeroType = "witch" | "jailer" | "assassin";
export type MinionType = "soldier" | "archer";
export type UnitType = HeroType | MinionType;

export type PieceRole = "king" | "unit";
export type MoveMotion = "free" | "straight";
export type OverlayKind = "attack" | "support" | "terrain";

export const HERO_TYPES: HeroType[] = ["witch", "jailer", "assassin"];
export const MINION_TYPES: MinionType[] = ["soldier", "archer"];

export type AbilityId = "rally" | "melee" | "swap" | "lock" | "strike" | "shoot";

export interface AbilityDef {
  id: AbilityId;
  cost: number;
  range: number;
  requiresLos: boolean;
  overlay: OverlayKind;
}

export interface PieceDef {
  type: PieceType;
  role: PieceRole;
  moveRange: number;
  moveCost: number;
  moveMotion: MoveMotion;
  abilities: AbilityDef[];
  draftCost: number;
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
export const UNIT_TYPES: UnitType[] = [...HERO_TYPES, ...MINION_TYPES];

export const PIECE_DEFS: Record<PieceType, PieceDef> = {
  king: {
    type: "king",
    role: "king",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      { id: "rally", cost: 2, range: 2, requiresLos: false, overlay: "support" },
      { id: "melee", cost: 1, range: 1, requiresLos: false, overlay: "attack" },
    ],
    draftCost: 0,
    emoji: "👑",
    name: "King",
  },
  witch: {
    type: "witch",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      { id: "swap", cost: 3, range: 3, requiresLos: false, overlay: "support" },
      { id: "melee", cost: 1, range: 1, requiresLos: false, overlay: "attack" },
    ],
    draftCost: 3,
    emoji: "🧙",
    name: "Witch",
  },
  jailer: {
    type: "jailer",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      { id: "lock", cost: 2, range: 2, requiresLos: false, overlay: "support" },
      { id: "melee", cost: 1, range: 1, requiresLos: false, overlay: "attack" },
    ],
    draftCost: 2,
    emoji: "👮",
    name: "Jailer",
  },
  assassin: {
    type: "assassin",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      { id: "strike", cost: 3, range: 3, requiresLos: false, overlay: "attack" },
      { id: "melee", cost: 1, range: 1, requiresLos: false, overlay: "attack" },
    ],
    draftCost: 3,
    emoji: "🥷",
    name: "Assassin",
  },
  soldier: {
    type: "soldier",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "melee", cost: 1, range: 1, requiresLos: false, overlay: "attack" }],
    draftCost: 1,
    emoji: "⚔️",
    name: "Soldier",
  },
  archer: {
    type: "archer",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "shoot", cost: 2, range: 2, requiresLos: true, overlay: "attack" }],
    draftCost: 2,
    emoji: "🏹",
    name: "Archer",
  },
};
