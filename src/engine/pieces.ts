export type PlayerId = 0 | 1;

export type PieceType = "king" | "witch" | "jailer" | "assassin" | "soldier" | "archer";

export type KingType = "king";
export type HeroType = "witch" | "jailer" | "assassin";
export type PawnType = "soldier" | "archer";
export type UnitType = HeroType | PawnType;

export type PieceRole = "king" | "unit";
export type MoveMotion = "free" | "straight";
export type OverlayKind = "attack" | "support" | "hextype";

export const HERO_TYPES: HeroType[] = ["witch", "jailer", "assassin"];
export const PAWN_TYPES: PawnType[] = ["soldier", "archer"];

export type AbilityId = "rally" | "melee" | "swap" | "lock" | "strike" | "shoot";

// Who this ability can target
export type TargetFilter =
  | "enemy-piece" // any enemy piece (not stone)
  | "enemy-or-stone" // enemy piece OR stone
  | "ally-piece" // any friendly piece (not self)
  | "any-piece" // any piece (not self)
  | "stone"; // only stones

// What happens when the ability resolves
export type AbilityEffect =
  | "kill" // remove target piece (respects guard)
  | "damage-stone" // deal 1 HP to stone
  | "kill-or-damage-stone" // kill piece or damage stone, depending on target
  | "lock" // prevent target from moving next turn
  | "swap" // swap two pieces (needs to2)
  | "rally" // pull ally 1 step toward caster
  | "teleport-kill"; // caster teleports to target hex and kills them

export interface AbilityDef {
  id: AbilityId;
  cost: number;
  range: number;
  requiresLos: boolean;
  overlay: OverlayKind;
  targetFilter: TargetFilter;
  effect: AbilityEffect;
}

export interface PieceDef {
  type: PieceType;
  role: PieceRole;
  moveRange: number;
  moveCost: number;
  moveMotion: MoveMotion;
  abilities: AbilityDef[];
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
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-or-stone",
        effect: "kill-or-damage-stone",
      },
      {
        id: "rally",
        cost: 2,
        range: 2,
        requiresLos: false,
        overlay: "support",
        targetFilter: "ally-piece",
        effect: "rally",
      },
    ],
    armyCost: 0,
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
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-or-stone",
        effect: "kill-or-damage-stone",
      },
      {
        id: "swap",
        cost: 3,
        range: 3,
        requiresLos: false,
        overlay: "support",
        targetFilter: "any-piece",
        effect: "swap",
      },
    ],
    armyCost: 3,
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
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-or-stone",
        effect: "kill-or-damage-stone",
      },
      {
        id: "lock",
        cost: 2,
        range: 2,
        requiresLos: false,
        overlay: "support",
        targetFilter: "enemy-piece",
        effect: "lock",
      },
    ],
    armyCost: 2,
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
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-or-stone",
        effect: "kill-or-damage-stone",
      },
      {
        id: "strike",
        cost: 3,
        range: 3,
        requiresLos: true,
        overlay: "attack",
        targetFilter: "enemy-piece",
        effect: "teleport-kill",
      },
    ],
    armyCost: 3,
    emoji: "🥷",
    name: "Assassin",
  },
  soldier: {
    type: "soldier",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-or-stone",
        effect: "kill-or-damage-stone",
      },
    ],
    armyCost: 1,
    emoji: "⚔️",
    name: "Soldier",
  },
  archer: {
    type: "archer",
    role: "unit",
    moveRange: 1,
    moveCost: 1,
    moveMotion: "free",
    abilities: [
      {
        id: "shoot",
        cost: 2,
        range: 2,
        requiresLos: true,
        overlay: "attack",
        targetFilter: "enemy-or-stone",
        effect: "kill-or-damage-stone",
      },
    ],
    armyCost: 2,
    emoji: "🏹",
    name: "Archer",
  },
};
