export type PlayerId = 0 | 1;

export type PieceType =
  | "commander"
  | "sovereign"
  | "crusader"
  | "warlord"
  | "vanguard"
  | "archer"
  | "shield"
  | "chariot"
  | "witch"
  | "magnet"
  | "jailer"
  | "sapper";

export type KingType = "commander" | "sovereign" | "crusader" | "warlord";
export type UnitType =
  "vanguard" | "archer" | "shield" | "chariot" | "witch" | "magnet" | "jailer" | "sapper";

export type PieceRole = "king" | "unit";
export type MoveMotion = "free" | "straight";
export type OverlayKind = "attack" | "support" | "terrain";

export type AbilityId =
  | "rally"
  | "decree"
  | "inspire"
  | "war-drum"
  | "charge"
  | "shoot"
  | "guard"
  | "ram"
  | "swap"
  | "pull"
  | "lock"
  | "place-stone"
  | "destroy-stone";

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

export const KING_TYPES: KingType[] = ["commander", "sovereign", "crusader", "warlord"];
export const UNIT_TYPES: UnitType[] = [
  "vanguard",
  "archer",
  "shield",
  "chariot",
  "witch",
  "magnet",
  "jailer",
  "sapper",
];

export const PIECE_DEFS: Record<PieceType, PieceDef> = {
  commander: {
    type: "commander",
    role: "king",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "rally", cost: 2, range: 2, requiresLos: false, overlay: "support" }],
    draftCost: 0,
    emoji: "🏰",
    name: "Commander",
  },
  sovereign: {
    type: "sovereign",
    role: "king",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "decree", cost: 3, range: 99, requiresLos: false, overlay: "support" }],
    draftCost: 0,
    emoji: "📜",
    name: "Sovereign",
  },
  crusader: {
    type: "crusader",
    role: "king",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "inspire", cost: 3, range: 2, requiresLos: false, overlay: "support" }],
    draftCost: 0,
    emoji: "⚜️",
    name: "Crusader",
  },
  warlord: {
    type: "warlord",
    role: "king",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "war-drum", cost: 3, range: 0, requiresLos: false, overlay: "support" }],
    draftCost: 0,
    emoji: "🥁",
    name: "Warlord",
  },
  vanguard: {
    type: "vanguard",
    role: "unit",
    moveRange: 2,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "charge", cost: 1, range: 2, requiresLos: false, overlay: "attack" }],
    draftCost: 1,
    emoji: "🗡️",
    name: "Vanguard",
  },
  archer: {
    type: "archer",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "shoot", cost: 2, range: 3, requiresLos: true, overlay: "attack" }],
    draftCost: 2,
    emoji: "🏹",
    name: "Archer",
  },
  shield: {
    type: "shield",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "guard", cost: 2, range: 1, requiresLos: false, overlay: "support" }],
    draftCost: 2,
    emoji: "🛡️",
    name: "Shield",
  },
  chariot: {
    type: "chariot",
    role: "unit",
    moveRange: 4,
    moveCost: 1,
    moveMotion: "straight",
    abilities: [{ id: "ram", cost: 1, range: 4, requiresLos: false, overlay: "attack" }],
    draftCost: 1,
    emoji: "🐎",
    name: "Chariot",
  },
  witch: {
    type: "witch",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "swap", cost: 3, range: 3, requiresLos: false, overlay: "support" }],
    draftCost: 3,
    emoji: "🔮",
    name: "Witch",
  },
  magnet: {
    type: "magnet",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "pull", cost: 2, range: 2, requiresLos: false, overlay: "attack" }],
    draftCost: 2,
    emoji: "🧲",
    name: "Magnet",
  },
  jailer: {
    type: "jailer",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [{ id: "lock", cost: 2, range: 2, requiresLos: false, overlay: "support" }],
    draftCost: 2,
    emoji: "⛓️",
    name: "Jailer",
  },
  sapper: {
    type: "sapper",
    role: "unit",
    moveRange: 2,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      { id: "place-stone", cost: 2, range: 1, requiresLos: false, overlay: "terrain" },
      { id: "destroy-stone", cost: 2, range: 1, requiresLos: false, overlay: "terrain" },
    ],
    draftCost: 2,
    emoji: "⛏️",
    name: "Sapper",
  },
};
