# Game Design Document

## Table of Contents

- [Game Design Document](#game-design-document)
  - [Table of Contents](#table-of-contents)
  - [Vocabulary](#vocabulary)
  - [Core Vision](#core-vision)
    - [Design Pillars](#design-pillars)
  - [Gameplay Loop \& Mechanics](#gameplay-loop--mechanics)
    - [Core Loop](#core-loop)
    - [Action Priority](#action-priority)
    - [Win Conditions](#win-conditions)
    - [Mana System](#mana-system)
    - [Army Assembly](#army-assembly)
    - [Hex Types](#hex-types)
    - [Turn Clock](#turn-clock)
  - [Pieces](#pieces)
    - [King 🤴🏻](#king-)
    - [Unit Pool](#unit-pool)
      - [Heroes](#heroes)
        - [🧙 Witch — army cost 3](#-witch--army-cost-3)
        - [👻 Ghost — army cost 3](#-ghost--army-cost-3)
        - [🥷 Assassin — army cost 3](#-assassin--army-cost-3)
      - [Pawns](#pawns)
        - [⚔️ Soldier — army cost 1](#️-soldier--army-cost-1)
        - [🏹 Archer — army cost 2](#-archer--army-cost-2)
    - [Piece Rules](#piece-rules)
      - [Action Stack](#action-stack)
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
| **Hero** | A named, unique unit. At most one of each hero type per army. |
| **Pawn** | A generic unit. Multiple copies of the same type are allowed in an army. |
| **Army** | One player's full force: king + heroes + pawns. Generated automatically before each game within a shared budget. |
| **Army cost** | The budget value of a piece, used when assembling armies. |
| **Mana** | The resource spent on actions. Refills fully each turn; unused mana is lost. |
| **Walk** | A logistics action: relocate a piece to a reachable empty hex within its walk range. One of several possible action types (others may be added in future). |
| **Turn** | One player's full action window, ending when they run out of mana or manually end their turn. |
| **Action** | Any mana-spending act by a piece — walk, melee, shoot, etc.. All actions exhaust the piece equally. |
| **Action Stack** | The LIFO stack of pending effects (arrivals, kills, pickups) that an action sets off. Resolved depth-first until empty or the game ends. |
| **Exhaust** | Each action a piece takes in one turn raises its next cost: base × (total actions taken + 1). |
| **Crown** | Win condition: get your king onto the Crown hex 👑 (center of the board), by any means. |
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

All actions are hex-targeted. Green overlay = walk destinations, colored overlay = other action targets. No sub-menus.

Hovering an action target previews its outcome on the board. For forced moves (Rally, Scare) an arrow and a translucent piece show where each affected piece will end up, and a red cross marks every piece that will die.

### Action Priority

Every piece has an ordered list of actions (the order of its table in [Pieces](#pieces), top to bottom): Melee first where the piece has it, Walk always last. For each hex, the list is tried from first to last and the **first action that works there is used** — the rest are skipped for that hex.

Example: an Assassin tapping an adjacent enemy uses Melee (1), not Strike (3). Strike is only used on enemies Melee can't reach. The AI follows the same rule.

### Win Conditions

- **Crown**: get your king onto the Crown hex 👑 (center of the board) — instant win. Walking, Rally, Scare, Swap, or a trampoline landing all count.
- **Regicide**: kill the enemy king.

Any piece may stand on the Crown hex. Only a king arriving there triggers the Crown victory, however it got there. If a scare or rally puts the enemy king on the Crown, the enemy wins.

These two conditions create a tension triangle:

- Rush center with king = fast win, but king is exposed to regicide
- Push army forward to threaten enemy king = slower, but safer
- Must balance offense and defense simultaneously

### Mana System

- Each player starts at 1 max mana, gains +1 per turn (cap 6).
- Mana fully refills on your turn start; unspent mana does not carry over.
- Reusing a piece exhausts it: `base × (total actions taken this turn + 1)`. All actions share one exhaust counter — taking any action raises the cost of the next one.

### Army Assembly

- There is a pool of king + hero pieces + pawn pieces.
- Before each game, each player gets: the king + up to all 3 heroes (one of each) + pawns filling remaining budget.
- Heroes are unique — at most one of each per army. Pawns are repeatable — multiple Soldiers and/or Archers allowed.
- Armies are constrained by total piece budget (each piece has an internal army cost).
- Both sides get equal budget — composition differs, total value is the same.
- Army assembly is fully automatic — game starts with armies already generated.
- Both players see each other's full army (full information pillar).

### Hex Types

All special hexes are placed symmetrically at game start.

- **Stones** 🪨: impassable. Block walking and line of sight. Indestructible — cannot be targeted by any action.
- **Crown hex** 👑: the center hex. Any piece can stand on it. A king that arrives there wins the game instantly.
- **ManaPickup** 🔷: appears on a random empty non-special hex. At most one on the board at a time. After being collected, a 3-turn cooldown begins; each subsequent turn without one on the map increases spawn probability (base 25%, +25% per drought turn). Arriving on it, by any means, grants the piece's owner +3 mana immediately.
- **Trampoline** ☄️ + landing: two symmetric trampolines, each with its own fixed landing hex at least 3 hexes away. Any piece that arrives on a trampoline, by any means, immediately moves to its landing hex. Any piece already there is destroyed (regardless of owner). The landing hex is coloured to signal where the piece will land. Pieces never rest on a trampoline hex. A landing is itself an arrival, so it can chain (see [Action Stack](#action-stack)).

### Turn Clock

60 seconds per turn. When mana is exhausted, a 3-second grace period auto-ends the turn.

## Pieces

### King 🤴🏻

King starts on your side. Losing your king = losing the game.

| Action | Range | Cost | Description |
| ------- | ----- | ---- | ----------- |
| Melee | 1 | 1 | Kill an adjacent enemy. |
| Rally | 2 | 2 | Pull target ally 1 hex toward king. Requires line of sight. The pulled piece's new hex is resolved as an arrival via the [Action Stack](#action-stack). |
| Walk | 1 | 1 | Relocate to any adjacent empty hex. Reaching the Crown hex 👑 wins the game. |

### Unit Pool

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

#### Action Stack

Every action resolves through one **Action Stack**, a LIFO stack of pending effects. Walk, Rally, Scare, Swap, and Strike all use it, and so do the effects they cause.

**Effects**

| Effect | What it does | May push |
| ------ | ------------ | -------- |
| Arrive(piece, hex) | Moves the piece to the hex, then checks what is there. | Trampoline: Kill(occupant of landing hex), then Arrive(piece, landing). ManaPickup: Collect. Crown: Win (king only). |
| Kill(piece) | Removes the piece from the board. | Regicide check: Win for the other player if it was a king. |
| Collect(owner) | Gives the owner +3 mana and removes the pickup. | Nothing. |
| Win(player) | Sets the winner. | Nothing. |

**Resolution loop**

1. The action pushes its initial effects (for example Scare: Kill(target) if crushed, else Arrive(target, destination)).
2. Pop the top effect and apply it. Any effects it triggers are pushed on top.
3. Repeat until the stack is empty or a winner is set.

**Rules**

- **LIFO / depth-first**: effects pushed by an effect resolve before anything already waiting below. One chain finishes before the next one starts.
- **Order of initial effects**: an action that creates several effects pushes them in reverse, so the first listed resolves first. Swap resolves the first-selected piece, then the second. Scare-crush resolves the target's Kill, then the blocker's.
- **Lazy checks**: an effect names its piece and checks the board when popped. If the piece is already dead, or no longer where the effect expects, the effect does nothing.
- **Game over stops resolution**: once a winner is set, the stack is discarded. The first win in resolution order counts, so if both kings die from one Scare, the first Kill resolved decides who loses.
- **Chains**: a trampoline landing is a new Arrive, so trampolines can lead to trampolines. A chain ending on the Crown wins for a king, and one ending on a ManaPickup collects it.
- **Loop guard**: resolution stops after a fixed number of effects (e.g. 100). Map layouts should not contain trampoline loops.
- **Event log**: each applied effect is recorded in order, so the UI can animate the chain step by step.

Example: a Ghost scares an enemy piece onto a trampoline, and an ally of the Ghost stands on the landing hex. The stack runs Arrive(enemy, trampoline), then Kill(ally), then Arrive(enemy, landing). If that landing hex were the Crown and the enemy a king, Win(its owner) would be pushed next and the game would end.

#### Scare resolution

The target flees 1 hex directly away from the Ghost. The destination decides the outcome:

| Destination | Result |
| ----------- | ------ |
| Empty hex | Target arrives there (see [Action Stack](#action-stack)). |
| Crown hex | Target arrives there. A king there wins for its owner. |
| Trampoline | Target jumps to the landing hex and chains onward. Any piece there is destroyed. |
| ManaPickup | Target arrives there and its owner collects the pickup. |
| Stone | Target is crushed. The stone is unaffected. |
| Board edge | Target is crushed. |
| Another piece (any owner, king included) | **Both** the target and the piece behind it are crushed. |

- If the target survives, its destination is resolved through the [Action Stack](#action-stack). Friendly fire applies. Crushing your own piece, or your own king, is allowed and costs you that piece or the game.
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
- [ ] Save/load game state
- [ ] Sound design for new pieces/actions
- [ ] Balance testing with full army pool
- [ ] Exact army budget math (total budget, piece costs)
- [ ] Ghost balance — cost 3, crush into the enemy king for 2 mana, edge crushes
- [ ] Trampoline balance — landing hex placement, a king landing on the Crown via trampoline wins
