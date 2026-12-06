# Game Design Document

## Table of Contents

- [Game Design Document](#game-design-document)
  - [Table of Contents](#table-of-contents)
  - [Vocabulary](#vocabulary)
  - [Core Vision](#core-vision)
    - [Design Pillars](#design-pillars)
  - [Gameplay Loop \& Mechanics](#gameplay-loop--mechanics)
    - [Core Loop](#core-loop)
    - [Win Conditions](#win-conditions)
    - [Mana System](#mana-system)
    - [Army Assembly](#army-assembly)
    - [Hex Types](#hex-types)
    - [Turn Clock](#turn-clock)
  - [Pieces](#pieces)
    - [King](#king)
    - [Unit Pool](#unit-pool)
      - [Heroes](#heroes)
        - [🧙 Witch — army cost 3](#-witch--army-cost-3)
        - [👮 Jailer — army cost 2](#-jailer--army-cost-2)
        - [🥷 Assassin — army cost 3](#-assassin--army-cost-3)
      - [Pawns](#pawns)
        - [⚔️ Soldier — army cost 1](#️-soldier--army-cost-1)
        - [🏹 Archer — army cost 2](#-archer--army-cost-2)
    - [Piece Rules](#piece-rules)
  - [Game World, Story, \& Levels](#game-world-story--levels)
    - [Factions](#factions)
    - [Level Progression](#level-progression)
  - [Art \& Audio Direction](#art--audio-direction)
  - [Technical \& Production Notes](#technical--production-notes)
  - [What's Missing](#whats-missing)

## Vocabulary

| Term | Definition |
| ---- | ---------- |
| **Hex** | A single cell on the board. All positions and ranges are measured in hex steps. |
| **Board** | A radius-4 hexagonal grid (61 hexes total). |
| **Piece** | Any unit on the board — king, hero, or pawn. |
| **King** | The royal piece. Losing it ends the game (Regicide). The only piece that can occupy the center hex. |
| **Hero** | A named, unique unit. At most one of each hero type per army. |
| **Pawn** | A generic unit. Multiple copies of the same type are allowed in an army. |
| **Army** | One player's full force: king + heroes + pawns. Generated automatically before each game within a shared budget. |
| **Army cost** | The budget value of a piece, used when assembling armies. |
| **Mana** | The resource spent to move and use abilities. Refills fully each turn; unused mana is lost. |
| **Escalating cost** | Reusing the same piece in one turn multiplies its cost: base × (times used + 1). |
| **Ability** | A hex-targeted action a piece can perform, beyond basic movement. Each costs energy. |
| **Range** | Maximum hex distance for an ability target, measured in straight hex steps. |
| **Line of sight (LoS)** | A clear path between two hexes, unobstructed by pieces or stones. Required by some abilities. |
| **Move** | Relocate a piece to a reachable empty hex within its move range. Always available unless locked. |
| **Turn** | One player's full action window, ending when they run out of energy or manually end their turn. |
| **Crown** | Win condition: move your king onto the center hex. |
| **Regicide** | Win condition: kill the enemy king. |

## Core Vision

- **Title**: Hexality
- **Elevator Pitch**: A hex-grid tactics game where each side fields a unique army and races their king to the center — or kills the enemy king trying.
- **Genre & Target Audience**: Abstract turn-based strategy for fans of chess variants and Into the Breach. Casual enough for a lunch break, deep enough for repeat play.
- **Platforms**: Browser (desktop + mobile). No install, instant-load.

### Design Pillars

- **Each decision has a cost** — resources are limited and must be managed carefully
- **Games end fast** — each session is under 10 minutes
- **No randomness in gameplay** — no dice, no cards, no RNG during the match
- **Mobile-first** — minimum UI, tap-to-act UX
- **Board is the gameplay** — no floating overlays, no inventory
- **Full information** — everything visible to both players at all times

## Gameplay Loop & Mechanics

### Core Loop

Select piece -> tap target hex -> spend mana -> repeat until out of mana or end turn -> opponent's turn.

All actions are hex-targeted. Green overlay = move destinations, ability color overlay = ability targets. No sub-menus.

### Win Conditions

- **Crown**: move your king onto the center hex — instant win.
- **Regicide**: kill the enemy king.

The center hex cannot be occupied by any non-king piece. Only a king stepping onto it triggers the crown victory.

These two conditions create a tension triangle:

- Rush center with king = fast win, but king is exposed to regicide
- Push army forward to threaten enemy king = slower, but safer
- Must balance offense and defense simultaneously

### Mana System

- Each player starts at 1 max mana, gains +1 per turn (cap 6).
- Mana fully refills on your turn start; unspent mana does not carry over.
- Reusing the same piece in one turn escalates: cost = base x (timesUsed + 1).

### Army Assembly

- There is a pool of king + hero pieces + pawn pieces.
- Before each game, each player gets: the king + up to all 3 heroes (one of each) + pawns filling remaining budget.
- Heroes are unique — at most one of each per army. Pawns are repeatable — multiple Soldiers and/or Archers allowed.
- Armies are constrained by total piece budget (each piece has an internal army cost).
- Both sides get equal budget — composition differs, total value is the same.
- Army assembly is fully automatic — game starts with armies already generated.
- Both players see each other's full army (full information pillar).

### Hex Types

- **Stones**: impassable hexes. Block movement and line of sight.
- **Swamps**: passable but cost 2 move steps to enter.
- Both placed symmetrically at game start.
- **All stones have 2 HP** — any piece with an attack ability can target a stone. Two hits destroy it, opening a new path. Applies to starting stones and Sapper-placed stones equally.

### Turn Clock

60 seconds per turn. When mana is exhausted, a 3-second grace period auto-ends the turn.

## Pieces

Every piece has: **Move** (always available) + one or more **Abilities** (each hex-targeted, each costs mana). One piece per type per player — losing it means losing that capability permanently.

Each row in the tables below is one distinct action. `Move` rows show range and mana cost of moving. Ability rows show range and mana cost of that ability.

### King

King starts on your side. Losing your king = losing the game.

| Action  | Range | Cost | Description |
| ------- | ----- | ---- | ----------- |
| Move    | 1     | 1    | Relocate to any adjacent empty hex. |
| Rally   | 2     | 2    | Pull target ally 1 hex toward king. |
| Melee   | 1     | 1    | Kill an adjacent enemy. |

### Unit Pool

Units are split into **heroes** (unique — at most one per army) and **pawns** (repeatable — multiple copies allowed).

#### Heroes

##### 🧙 Witch — army cost 3

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Move   | 1     | 1    | Relocate to any adjacent empty hex. |
| Swap   | 3     | 3    | Swap positions of any two pieces within range 3. |
| Melee  | 1     | 1    | Kill an adjacent enemy. |

##### 👮 Jailer — army cost 2

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Move   | 1    | 1    | Relocate to any adjacent empty hex. |
| Lock   | 2     | 2    | Target enemy cannot move next turn (can still use abilities). |
| Melee  | 1     | 1    | Kill an adjacent enemy. |

##### 🥷 Assassin — army cost 3

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Move   | 1     | 1    | Relocate to any adjacent empty hex. |
| Strike | 3     | 3    | Teleport to an isolated enemy's hex and kill them (target must have no allies adjacent). |
| Melee  | 1     | 1    | Kill an adjacent enemy. |

#### Pawns

##### ⚔️ Soldier — army cost 1

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Move   | 1     | 1    | Relocate to any adjacent empty hex. |
| Melee  | 1     | 1    | Kill an adjacent enemy. |

##### 🏹 Archer — army cost 2

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Move   | 1     | 1    | Relocate to any adjacent empty hex. |
| Shoot  | 2     | 2    | Kill target at range 2. Requires line of sight (blocked by pieces/stones). Can also target stones (deals 1 HP damage). |

### Piece Rules

- All pieces die in one hit (except stones which take 2 hits).
- Center hex: only the king can occupy it (instant crown win).

## Game World, Story, & Levels

<!-- TODO: The game currently has no narrative. Consider:
- A one-paragraph premise for the two factions (Kingdom vs Dominion)
- Why is each king fighting?
- Does the game benefit from story, or is pure-abstract the right identity?
- If story is added: tone (mythic? ironic? silent?) -->

### Factions

- **Kingdom** (Player 0): purple accent.
- **Dominion** (Player 1): orange accent.

Currently purely cosmetic — same draft pool, same rules for both sides.

### Level Progression

Single fixed map (radius-4 hex board with starting stones and swamps). No level progression.

<!-- TODO: Consider:
- Multiple maps with different stone/swamp layouts
- Map selection / random map option -->

## [Art & Audio Direction](/docs/ART.md)

## [Technical & Production Notes](/docs/TECH.md)

## What's Missing

- [ ] Story / narrative premise
- [ ] Multiple maps or map editor
- [ ] Online multiplayer
- [ ] Tutorial or rules explanation in-game
- [ ] Accessibility (keyboard navigation, screen reader support)
- [ ] Save/load game state
- [ ] Sound design for new pieces/abilities
- [ ] Balance testing with full army pool
- [ ] Can king be guarded by Shield? (decide)
- [ ] Exact army budget math (total budget, piece costs)
- [ ] Visual indicators for: guard status, lock status, stone HP
- [ ] Sapper stone placement — can you wall in a king completely? (probably needs a rule against it)
