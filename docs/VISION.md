# Hexality Rework — Vision

## Origin

Long ago, inspired by chess, I created a browser game called Hexality: two players, pieces with movement patterns, kill the opponent's king on a hexagonal grid (like Heroes III). Pieces included pawns, archers, aces, knights, swappers, kamikazes, and catapults. The game felt too slow and lacked tactical depth.

Reference: <https://docs.google.com/document/d/1cR3o0CFlFG9QWZ0vrETtoHDtJCRd0xFR_WvpjVLRy0o/edit?usp=sharing>

## Core Philosophy

The player is a god in an inanimate world — spending their power to bring life and meaning to pieces. Pieces don't act on their own; everything costs energy.

## Rules

- **Turn-based**, two players, alternating turns
- **Energy** is the single resource — grows each turn (inspired by Hearthstone's mana curve)
- Every action (move, attack, ability) costs energy
- Each piece has **one life** and deals **one damage**
- **No randomness** — no dice, no cards, no RNG
- **Full information** — everything visible to both players at all times

## Win Condition

Your king is a captured piece on the board — held in a fixed prison cell in enemy territory. **Rescue your king by moving any of your pieces onto his cell.** The king can move himself, but at a steep energy cost, making him effectively frozen without heavy investment.

## Pieces

Three piece types to start:

| Piece | Move | Attack | Role |
|-------|------|--------|------|
| **Soldier** | 1 hex, any direction | Adjacent hex | Cheap generalist; energy-efficient workhorse |
| **Scout** | Up to 3 hexes | Cannot attack | Fast repositioner; threatens the king's cell or blocks paths; fragile if cornered |
| **Warden** | 1 hex | Any hex within 2 range | Slow but has reach; threatens without being adjacent; tactical anchor |

## Map

Hexagonal grid (like the original). Size and shape TBD.

## UI Principles

- **Mobile-first**, but playable on desktop
- **UI-less control** — no floating buttons, HP bars, or overlays; all interaction through the board itself
- Clean, minimal, readable at a glance

## Inspired By

- Chess
- Heroes of Might & Magic III
- Into the Breach
- Hearthstone (energy/mana curve)

## Open Questions

- Energy curve: fixed growth (+1/turn) or variable?
- Map size and starting layout (king's prison cell position, starting positions)
- Energy costs per action per piece type
- Could expand to more than 2 players later, but turn-based pacing makes this tricky
