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
    - [Energy System](#energy-system)
    - [Draft System](#draft-system)
    - [Terrain](#terrain)
    - [Turn Timer](#turn-timer)
  - [Pieces](#pieces)
    - [King](#king)
    - [Unit Pool](#unit-pool)
      - [Heroes](#heroes)
      - [Minions](#minions)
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
| **Center hex** | The single hex at (0,0). Only a king may occupy it; doing so wins instantly (Crown). |
| **Piece** | Any unit on the board — king, hero, or minion. |
| **King** | The royal piece. Losing it ends the game (Regicide). The only piece that can occupy the center hex. |
| **Hero** | A named, unique unit. At most one of each hero type per squad. |
| **Minion** | A generic unit. Multiple copies of the same type are allowed in a squad. |
| **Squad** | One player's full army: king + heroes + minions. |
| **Draft** | The automatic pre-game process that generates each player's squad within a shared budget. |
| **Draft cost** | The budget value of a piece, used during drafting. |
| **Energy** | The resource spent to move and use abilities. Refills fully each turn; unused energy is lost. |
| **Escalating cost** | Reusing the same piece in one turn multiplies its cost: base × (times used + 1). |
| **Ability** | A hex-targeted action a piece can perform, beyond basic movement. Each costs energy. |
| **Range** | Maximum hex distance for an ability target, measured in straight hex steps. |
| **Line of sight (LoS)** | A clear path between two hexes, unobstructed by pieces or stones. Required by some abilities. |
| **Move** | Relocate a piece to a reachable empty hex within its move range. Always available unless locked. |
| **Crown** | Win condition: move your king onto the center hex. |
| **Regicide** | Win condition: kill the enemy king. |
| **Turn** | One player's full action window, ending when they run out of energy or manually end their turn. |

## Core Vision

- **Title**: Hexality
- **Elevator Pitch**: A hex-grid tactics game where each side drafts a unique army and races their king to the center — or kills the enemy king trying.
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

Select piece -> tap target hex -> spend energy -> repeat until out of energy or end turn -> opponent's turn.

All actions are hex-targeted. Green overlay = move destinations, ability color overlay = ability targets. No sub-menus.

### Win Conditions

- **Crown**: move your king onto the center hex — instant win.
- **Regicide**: kill the enemy king.

The center hex cannot be occupied by any non-king piece. Only a king stepping onto it triggers the crown victory.

These two conditions create a tension triangle:

- Rush center with king = fast win, but king is exposed to regicide
- Push army forward to threaten enemy king = slower, but safer
- Must balance offense and defense simultaneously

### Energy System

- Each player starts at 1 max energy, gains +1 per turn (cap 6).
- Energy fully refills on your turn start; unspent energy does not carry over.
- Reusing the same piece in one turn escalates: cost = base x (timesUsed + 1).

### Draft System

- There is a pool of 1 king + 3 hero types + 2 minion types.
- Before each game, each player gets: the king + up to all 3 heroes (one of each) + minions filling remaining budget.
- Heroes are unique — at most one of each per squad. Minions are repeatable — multiple Soldiers and/or Archers allowed.
- Draft is constrained by total piece budget (each piece has an internal draft cost).
- Both sides get equal budget — composition differs, total value is the same.
- Draft is fully automatic — game starts with armies already generated.
- Both players see each other's full army (full information pillar).

### Terrain

- **Stones**: impassable hexes. Block movement and line of sight.
- **Swamps**: passable but cost 2 move steps to enter.
- Both placed symmetrically at game start.
- **All stones have 2 HP** — any piece with an attack ability can target a stone. Two hits destroy it, opening a new path. Applies to starting stones and Sapper-placed stones equally.

### Turn Timer

60 seconds per turn. When energy is exhausted, a 3-second grace period auto-ends the turn.

## Pieces

Every piece has: move (always available) + N abilities (each hex-targeted, each costs energy). One piece per type per player — losing it means losing that capability permanently.

### King

King starts on your side. Move range 1. Losing your king = losing the game.

| Piece   | Move | Ability | Cost | Description                                        |
| ------- | ---- | ------- | ---- | -------------------------------------------------- |
| 👑 King | 1    | Rally   | 2    | Pull target ally 1 hex toward king. Can also melee-attack adjacent enemies. |

### Unit Pool

Units are split into **heroes** (unique — at most one per squad) and **minions** (repeatable — multiple copies allowed).

#### Heroes

| Hero | Move | Ability | Range | Cost | Description |
| ----------- | ---- | ------- | ----- | ---- | ------------------------------------------------------------- |
| 🔮 Witch | 1 | Swap | 3 | 3 | Swap positions of any two pieces within range 3. Can melee-attack adjacent enemies. |
| ⛓️ Jailer | 1 | Lock | 2 | 2 | Target enemy cannot move next turn (can still use abilities). Can melee-attack adjacent enemies. |
| 🗡️ Assassin | 1 | Strike | 3 | 3 | Target an isolated enemy (no allied pieces adjacent to them) within range 3 — teleport to their hex and kill them. Can melee-attack adjacent enemies. |

#### Minions

| Minion      | Move | Ability      | Range | Cost | Description                                        |
| ----------- | ---- | ------------ | ----- | ---- | -------------------------------------------------- |
| ⚔️ Soldier | 1    | Melee Attack | adj   | 1    | Move 1 hex, kill adjacent enemy.                   |
| 🏹 Archer   | 1    | Shoot (kill) | 2     | 2    | Kill target at range 2, requires line of sight (blocked by pieces/stones). |

### Piece Rules

- All pieces die in one hit (except stones which take 2).
- King and all heroes can melee-attack adjacent enemies (cost TBD).
- Center hex: only kings can occupy it (instant crown win).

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
- [ ] Balance testing with full draft pool
- [ ] Can king be guarded by Shield? (decide)
- [ ] Exact draft budget math (total budget, piece costs)
- [ ] Visual indicators for: guard status, lock status, stone HP
- [ ] Sapper stone placement — can you wall in a king completely? (probably needs a rule against it)
