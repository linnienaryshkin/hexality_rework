export type PlayerId = 0 | 1;

export type PieceType = "king" | "witch" | "jailer" | "assassin" | "soldier" | "archer";

export type KingType = "king";
export type HeroType = "witch" | "jailer" | "assassin";
export type PawnType = "soldier" | "archer";
export type UnitType = HeroType | PawnType;

export type PieceRole = "king" | "unit";
export type OverlayKind = "walk" | "attack" | "support" | "hextype";

export const HERO_TYPES: HeroType[] = ["witch", "jailer", "assassin"];
export const PAWN_TYPES: PawnType[] = ["soldier", "archer"];

export type ActionId = "rally" | "melee" | "swap" | "lock" | "strike" | "shoot" | "walk";

export const ACTION_LABELS: Record<ActionId, string> = {
  walk: "Walk",
  rally: "Rally",
  melee: "Melee",
  swap: "Swap",
  lock: "Lock",
  strike: "Strike",
  shoot: "Shoot",
};

// Who this action can target
export type TargetFilter =
  | "enemy-piece" // any enemy piece (not stone)
  | "ally-piece" // any friendly piece (not self)
  | "any-piece" // any piece (not self)
  | "empty-hex"; // unoccupied hex (walk)

// What happens when the action resolves
export type ActionEffect =
  | "kill" // remove target piece
  | "lock" // prevent target from walking next turn
  | "swap" // swap two pieces (needs to2)
  | "rally" // pull ally 1 step toward caster
  | "teleport-kill" // caster teleports to target hex and kills them
  | "walk"; // caster relocates to target hex

export interface ActionDef {
  id: ActionId;
  cost: number;
  range: number;
  requiresLos: boolean;
  overlay: OverlayKind;
  targetFilter: TargetFilter;
  effect: ActionEffect;
}

export interface PieceDef {
  type: PieceType;
  role: PieceRole;
  /**
   * Actions in PRIORITY order. When a click on a hex could trigger more than one
   * action, the one earliest in this list is used. Walk is just another action and
   * is listed last.
   */
  actions: ActionDef[];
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

const WALK: ActionDef = {
  id: "walk",
  cost: 1,
  range: 1,
  requiresLos: false,
  overlay: "walk",
  targetFilter: "empty-hex",
  effect: "walk",
};

export const PIECE_DEFS: Record<PieceType, PieceDef> = {
  king: {
    type: "king",
    role: "king",
    actions: [
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-piece",
        effect: "kill",
      },
      {
        id: "rally",
        cost: 2,
        range: 2,
        requiresLos: true,
        overlay: "support",
        targetFilter: "ally-piece",
        effect: "rally",
      },
      WALK,
    ],
    armyCost: 0,
    emoji: "🤴🏻",
    name: "King",
  },
  witch: {
    type: "witch",
    role: "unit",
    actions: [
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-piece",
        effect: "kill",
      },
      {
        id: "swap",
        cost: 3,
        range: 3,
        requiresLos: true,
        overlay: "support",
        targetFilter: "any-piece",
        effect: "swap",
      },
      WALK,
    ],
    armyCost: 3,
    emoji: "🧙",
    name: "Witch",
  },
  jailer: {
    type: "jailer",
    role: "unit",
    actions: [
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-piece",
        effect: "kill",
      },
      {
        id: "lock",
        cost: 2,
        range: 2,
        requiresLos: true,
        overlay: "support",
        targetFilter: "enemy-piece",
        effect: "lock",
      },
      WALK,
    ],
    armyCost: 2,
    emoji: "👮",
    name: "Jailer",
  },
  assassin: {
    type: "assassin",
    role: "unit",
    actions: [
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-piece",
        effect: "kill",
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
      WALK,
    ],
    armyCost: 3,
    emoji: "🥷",
    name: "Assassin",
  },
  soldier: {
    type: "soldier",
    role: "unit",
    actions: [
      {
        id: "melee",
        cost: 1,
        range: 1,
        requiresLos: false,
        overlay: "attack",
        targetFilter: "enemy-piece",
        effect: "kill",
      },
      WALK,
    ],
    armyCost: 1,
    emoji: "⚔️",
    name: "Soldier",
  },
  archer: {
    type: "archer",
    role: "unit",
    actions: [
      {
        id: "shoot",
        cost: 2,
        range: 2,
        requiresLos: true,
        overlay: "attack",
        targetFilter: "enemy-piece",
        effect: "kill",
      },
      WALK,
    ],
    armyCost: 2,
    emoji: "🏹",
    name: "Archer",
  },
};
