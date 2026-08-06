# Game Design Document

## Table of Contents

- [Game Design Document](#game-design-document)
  - [Table of Contents](#table-of-contents)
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
    - [King Variants](#king-variants)
    - [Unit Pool](#unit-pool)
    - [Piece Rules](#piece-rules)
  - [Game World, Story, \& Levels](#game-world-story--levels)
    - [Factions](#factions)
    - [Level Progression](#level-progression)
  - [Art \& Audio Direction](#art--audio-direction)
  - [Technical \& Production Notes](#technical--production-notes)
  - [What's Missing](#whats-missing)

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

- There is a pool of 8 unit types and 4 king variants.
- Before each game, each player is randomly assigned 1 king variant + 4 units from the pool.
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

### King Variants

King starts on your side. Move range 1 for all variants. Losing your king = losing the game.

| King          | Ability            | Cost | Description                                                     |
| ------------- | ------------------ | ---- | --------------------------------------------------------------- |
| 🏰 Commander  | Rally              | 2    | Pull target ally 1 hex toward king                              |
| 📜 Sovereign  | Decree             | 3    | Reset target ally's "times used" counter this turn              |
| ⚜️ Crusader   | Inspire            | 3    | Target ally's next action this turn costs 0 energy              |
| 🥁 Warlord    | War Drum           | 3    | All allies within 2 hexes get +1 move range this turn           |

### Unit Pool

| Piece       | Move | Ability         | Range | Cost | Draft | Description                                                         |
| ----------- | ---- | --------------- | ----- | ---- | ----- | ------------------------------------------------------------------- |
| 🗡️ Vanguard | 2    | Charge + Push   | —     | 1    | 1     | Move to target hex, push adjacent enemy 1 hex away                  |
| 🏹 Archer   | 1    | Shoot (kill)    | 3     | 2    | 2     | Kill target at range 3, requires line of sight (blocked by pieces/stones) |
| 🛡️ Shield   | 1    | Guard           | adj   | 2    | 2     | Target adjacent ally survives one killing blow (lasts until Shield's next turn). Shield itself dies in one hit |
| 🐎 Chariot  | 4*   | Ram (kill)      | —     | 1    | 1     | Moves only in straight lines. Ram = kill piece at end of charge     |
| 🔮 Witch    | 1    | Swap            | 3     | 3    | 3     | Swap positions of any two pieces within range 3 of Witch            |
| 🧲 Magnet   | 1    | Pull            | 2     | 2    | 2     | Drag target enemy 1-2 hexes toward Magnet                           |
| ⛓️ Jailer   | 1    | Lock            | 2     | 2    | 2     | Target enemy cannot move next turn (can still use abilities)        |
| ⛏️ Sapper   | 2    | Place/Destroy   | adj   | 2    | 2     | Place a stone on adjacent empty hex OR destroy adjacent stone in 1 action |

*Chariot move is 4 but restricted to single hex direction (straight line only).

### Piece Rules

- All pieces die in one hit (except stones which take 2).
- Shield's guard absorbs one killing blow, then pops.
- King cannot be guarded (too strong) — or can it? TBD.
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

<!-- TODO:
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
-->
