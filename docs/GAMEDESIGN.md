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
    - [Turn Clock](#turn-clock)
    - [Mana System](#mana-system)
    - [Army Assembly](#army-assembly)
    - [Hex Types](#hex-types)
  - [Pieces](#pieces)
    - [King 🤴🏻](#king-)
    - [Piece Pool](#piece-pool)
      - [Heroes](#heroes)
        - [🧙 Witch — army cost 3](#-witch--army-cost-3)
        - [👻 Ghost — army cost 3](#-ghost--army-cost-3)
        - [🥷 Assassin — army cost 3](#-assassin--army-cost-3)
      - [Pawns](#pawns)
        - [⚔️ Soldier — army cost 1](#️-soldier--army-cost-1)
        - [🏹 Archer — army cost 2](#-archer--army-cost-2)
    - [Piece Rules](#piece-rules)
      - [Action Log](#action-log)
      - [Scare resolution](#scare-resolution)
  - [Game World, Story, \& Levels](#game-world-story--levels)
    - [Factions](#factions)
    - [Level Progression](#level-progression)
  - [Art \& Audio Direction](#art--audio-direction)
  - [Solution Architecture Document](#solution-architecture-document)
  - [What's Missing](#whats-missing)

## Vocabulary

| Term | Definition |
| ---- | ---------- |
| **Hex** | A single cell on the board. All positions and ranges are measured in hex steps. |
| **Board** | A radius-4 hexagonal grid (61 hexes total). |
| **Piece** | Any unit on the board — king, hero, or pawn. |
| **King** | The royal piece. Losing it ends the game (Regicide). |
| **Army** | One player's piece group: king + heroes + pawns. |
| **Hero** | A named, unique unit. At most one of each hero type per army. |
| **Pawn** | A generic unit. Multiple copies of the same type are allowed in an army. |
| **Army cost** | The budget value of a piece, used when assembling armies. |
| **Mana** | The resource spent on actions. Refills fully each turn. |
| **Exhaust** | Each action a piece takes in one turn raises its next cost: base × (total actions taken + 1). |
| **Turn** | One player's full action window, ending when they run out of mana or manually end their turn. |
| **Action** | One atomic thing that happens in the game: a piece attacks (`melee`, `shoot`, `strike`, `scare`), walks, is rallied or swapped, jumps on a trampoline; a pickup appears (`manaSpawn`) or is collected (`manaCollect`); a player ends their turn (`endTurn`). Everything that happens is an Action. |
| **Action Log** | The append-only record of every Action, processed first in, first out. Re-running it from an empty board gives the current board. Shown to players as the Action Log in the menu. |
| **Crown** | Win condition: get your king onto the Crown hex 👑 (center of the board), by any means. |
| **Regicide** | Win condition: kill the enemy king. |

## Core Vision

- **Title**: Hexality
- **Elevator Pitch**: A hex-grid tactics game where each side fields a unique army and races their king to the center — or kills the enemy king trying.
- **Genre & Target Audience**: Abstract turn-based strategy for fans of chess variants and Into the Breach. Casual enough for a lunch break, deep enough for repeat play.
- **Platforms**: Browser (mobile first).

### Design Pillars

- **Each decision has a cost** — resources are limited and must be managed carefully
- **Games end fast** — each session is under 10 minutes
- **No randomness in gameplay** — no dice, no cards, no RNG during the match
- **Mobile-first** — minimum UI, tap-to-act (mobile-friendly) UX
- **Board is the gameplay** — all actions are hex-targeted, no sub-menus, no hidden information
- **Full information** — everything visible to both players at all times

## Gameplay Loop & Mechanics

### Core Loop

Select piece -> tap target hex -> spend mana -> repeat until out of mana -> opponent's turn.

All actions are hex-targeted.

<!-- TODO: Reconsider this mechanic, either make it available for mobile users or remove -->
Hovering an action target previews its outcome and mana cost.

### Win Conditions

- **Crown**: get your king onto the Crown hex 👑 (center of the board) — instant win.
- **Regicide**: kill the enemy king.

Any piece may stand on the Crown hex. Only a king arriving there triggers the Crown victory, however it got there.

These two conditions create a tension triangle:

- Rush center with king = fast win, but king is exposed to regicide
- Push army forward to threaten enemy king = slower, but safer
- Must balance offense and defense simultaneously

### Turn Clock

60 seconds per turn. When mana is exhausted, a 3-second grace period auto-ends the turn.

### Mana System

- Each player starts at 1 max mana, gains +1 per turn (cap 6).
- Mana fully refills on your turn start.
- Reusing a piece exhausts it: `base × (total actions taken this turn + 1)`. All actions share one exhaust counter — taking any action raises the cost of the next one.

### Army Assembly

- There is a pool of king + hero pieces + pawn pieces.
- Before each game, each player gets: the king + up to all 3 heroes (one of each) + pawns filling remaining budget.
- Heroes are unique — at most one of each per army. Pawns are repeatable — multiple Soldiers and/or Archers allowed.
- Armies are constrained by total piece budget (each piece has an internal army cost).
- Both sides get equal budget — composition differs, total value is the same.
- Army assembly is fully automatic — game starts with armies already generated.

### Hex Types

All special hexes are placed symmetrically at game start.

- **Stones** 🪨: impassable. Block walking and line of sight. Indestructible — cannot be targeted by any action.
- **Crown hex** 👑: the center hex. Any piece can stand on it. A king that arrives there wins the game instantly.
- **ManaPickup** 🔷: appears on a random empty non-special hex. At most one on the board at a time. After being collected, a 3-turn cooldown begins; each subsequent turn without one on the map increases spawn probability (base 25%, +25% per drought turn). Arriving on it, by any means, grants the piece's owner +3 mana immediately.
- **Trampoline** ☄️ + landing with a fixed landing hex at least 3 hexes away. Any piece that arrives on a trampoline, immediately moves to its landing hex. Any piece already there is destroyed. The landing hex is coloured to signal where the piece will land.

## Pieces

### King 🤴🏻

King starts on your side. Losing your king = losing the game.

| Action | Range | Cost | Description |
| ------- | ----- | ---- | ----------- |
| Melee | 1 | 1 | Kill an adjacent enemy. |
| Rally | 2 | 2 | Pull target ally 1 hex toward king. Requires line of sight. The pull moves the ally, and hex effects apply, see the [Action Log](#action-log), so hex effects apply. |
| Walk | 1 | 1 | Relocate to any adjacent empty hex. Reaching the Crown hex 👑 wins the game. |

### Piece Pool

Units are split into **heroes** (unique — at most one per army) and **pawns** (repeatable — multiple copies allowed).

#### Heroes

##### 🧙 Witch — army cost 3

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Melee | 1 | 1 | Kill an adjacent enemy. |
| Swap | 3 | 3 | Swap positions of any two pieces within range 3. Requires line of sight. |
| Walk | 1 | 1 | Relocate to any adjacent empty hex. |

##### 👻 Ghost — army cost 3

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Scare | 2 | 2 | Frighten a target enemy so it flees 1 hex directly away from the Ghost. Works at distance 1 or 2. The target must be in a straight line (one of the 6 hex axes) and visible (line of sight). If the destination is blocked, the target is crushed. See [Scare resolution](#scare-resolution). |
| Walk | 1 | 1 | Relocate to any adjacent empty hex. |

##### 🥷 Assassin — army cost 3

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Melee | 1 | 1 | Kill an adjacent enemy. |
| Strike | 3 | 3 | Teleport to an isolated enemy's hex and kill them (target must have no allies adjacent). Requires line of sight. |
| Walk | 1 | 1 | Relocate to any adjacent empty hex. |

#### Pawns

##### ⚔️ Soldier — army cost 1

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Melee | 1 | 1 | Kill an adjacent enemy. |
| Walk | 1 | 1 | Relocate to any adjacent empty hex. |

##### 🏹 Archer — army cost 2

| Action | Range | Cost | Description |
| ------ | ----- | ---- | ----------- |
| Shoot | 2 | 2 | Kill target at range 2. Requires line of sight (blocked by pieces/stones). |
| Walk | 1 | 1 | Relocate to any adjacent empty hex. |

### Piece Rules

- All pieces die in one hit.
- Crown hex 👑: any piece can stand on it; a king arriving there wins instantly.
- Trampoline kill counts as a regular death — triggers regicide/annihilation check.
- Every arrival, whether voluntary (Walk, Strike) or forced (Rally, Scare, Swap), is resolved the same way. There is no "forced moves skip hex effects" exception.
- Mana, exhaustion, turn order and the winner are **meta**: they live next to the board, not on it, and are not part of the Action Log.

#### Action Log

Everything that happens is an Action: an id plus arguments. The log is a plain list of Actions with two operations: **write** (append to the back) and **read** (by offset). The engine processes entries in offset order, keeping only a `processed` cursor and the latest board and meta; nothing else is stored. The army setup is the start of the log.

A player's click writes exactly one Action (e.g. `Melee(from, to)`). Its callback pays the cost, changes the board and may write follow-up Actions (trampoline jump, pickup) to the back of the log.

**Actions**

| Action | What it does | Written by |
| ------ | ------------ | ---------- |
| Melee / Shoot / Strike / Scare / Rally / Swap / Walk (from, to) | Pays the cost and does what its name says. | Player / AI |
| EndTurn(player, spawn?) | The turn passes. `spawn` is the hex for a new ManaPickup, rolled by the caller so replay never rolls dice. | Player / AI |
| Place(piece, hex) | A piece appears on an empty hex. | Army setup |
| Jump(piece, from, to) | Trampoline: whoever is on the landing hex dies, then the piece lands there. | Arrival on a trampoline |
| ManaSpawn(hex) | A ManaPickup appears. | EndTurn |
| ManaCollect(hex, owner) | The ManaPickup is removed and its owner gains +3 mana. | Arrival on the pickup |

**Processing loop**

1. Take the Action at the `processed` offset and run its callback on the current state.
2. If it is stale or invalid, it is **skipped**: nothing changes, the cursor still advances.
3. Otherwise apply its board and meta changes (mana, exhaustion, winner) and write its follow-ups to the **back** of the log.
4. Advance the cursor and repeat until nothing is pending, a winner is set, or 100 Actions were processed.

**Rules**

- **FIFO / breadth-first**: Actions run in the order they were written. Whatever an Action triggers waits behind everything already queued. Swap's two arrivals both happen before either trampoline jump they cause. A Scare crush kills the target, then the blocker, in that order.
- **Triggers**: a piece that arrives on a trampoline writes Jump(piece, trampoline, landing), which kills the landing occupant first. One that arrives on the ManaPickup writes ManaCollect. A king that ends on the Crown wins.
- **Stale Actions are skipped**: an Action says exactly which piece is on which hex. If the board has changed since it was queued (the piece is dead or elsewhere, the destination is taken), it does nothing: it triggers nothing and has no effect on the meta. It is still logged, but changes nothing, so replay gives the same result and the UI does not animate it.
- **Game over stops processing**: once a winner is set, Actions still pending are never processed. The first win in processing order counts, so if both kings die from one Scare, the target dies first and decides who loses.
- **Chains**: a trampoline landing is another arrival, so trampolines can lead to trampolines. A chain ending on the Crown wins for a king, and one ending on a ManaPickup collects it.
- **Loop guard**: processing stops after a fixed number of Actions (100). Map layouts should not contain trampoline loops.
- **Animation**: the UI plays one frame per Action that changed the board, in log order, and shows each as a line in the Action Log. Players cannot act until the chain has finished playing.

Example: a Ghost scares an enemy piece onto a trampoline, and an ally of the Ghost stands on the landing hex. The log gets Move(enemy, start, trampoline), Kill(ally), Move(enemy, trampoline, landing). If that landing hex were the Crown and the enemy a king, its owner would win after the last Move and the game would end.

#### Scare resolution

The target flees 1 hex directly away from the Ghost. The destination decides the outcome:

| Destination | Result |
| ----------- | ------ |
| Empty hex | Target moves there (see [Action Log](#action-log)). |
| Crown hex | Target moves there. A king there wins for its owner. |
| Trampoline | Target jumps to the landing hex and chains onward. Any piece there is destroyed. |
| ManaPickup | Target moves there and its owner collects the pickup. |
| Stone | Target is crushed. The stone is unaffected. |
| Board edge | Target is crushed. |
| Another piece (any owner, king included) | **Both** the target and the piece behind it are crushed. |

- If the target survives, its move goes through the [Action Log](#action-log). Friendly fire applies. Crushing your own piece, or your own king, is allowed and costs you that piece or the game.
- Kings are treated like any other piece. Crushing one is Regicide.
- Scare targets enemies only, not allies.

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

Single fixed map (radius-4 hex board with stones, trampolines, and a ManaPickup spawn system). No level progression.

<!-- TODO: Consider:
- Multiple maps with different stone/swamp layouts
- Map selection / random map option -->

## [Art & Audio Direction](/docs/ART.md)

## [Solution Architecture Document](/docs/SAD.md)

## What's Missing

- [ ] Story / narrative premise
- [ ] Multiple maps or map editor
- [ ] Online multiplayer
- [ ] Tutorial or rules explanation in-game
- [ ] Accessibility (keyboard navigation, screen reader support)
- [ ] Save/load game state: serialize the Action Log and replay it
- [ ] Undo / time travel: replay the Action Log up to Action N
- [ ] Put meta in the Action Log (mana spend, exhaustion, end turn, turn start) so a whole game can be replayed from the log alone
- [ ] AI that searches over Actions instead of whole materialized states
- [ ] Decide whether the chess clock should pause while a chain of Actions is animating
- [ ] Sound design for new pieces/actions
- [ ] Balance testing with full army pool
- [ ] Exact army budget math (total budget, piece costs)
- [ ] Ghost balance — cost 3, crush into the enemy king for 2 mana, edge crushes
- [ ] Trampoline balance — landing hex placement, a king landing on the Crown via trampoline wins
