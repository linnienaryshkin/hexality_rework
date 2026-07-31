# Hexality Rework — Vision

## Origin

Long ago, inspired by chess, I created a browser game called Hexality: two players, pieces with movement patterns, kill the opponent's king on a hexagonal grid (like Heroes III). Pieces included pawns, archers, aces, knights, swappers, kamikazes, and catapults. The game felt too slow and lacked tactical depth.

Reference: <https://docs.google.com/document/d/1cR3o0CFlFG9QWZ0vrETtoHDtJCRd0xFR_WvpjVLRy0o/edit?usp=sharing>

## Core Philosophy

The player is a god in an inanimate world — spending their power to bring life and meaning to pieces. Pieces don't act on their own; everything costs energy.

## Rules

- **Turn-based**, two players (⚜️ Kingdom vs ☠️ Dominion), alternating turns
- **Energy** is the single resource — grows +1 per turn up to 10 (inspired by Hearthstone's mana curve)
- Every action (move, attack) costs energy; unspent energy does not carry over
- Using the same piece again this turn escalates its cost ×2, ×3…
- Each piece has **one life** and deals **one damage**
- **No randomness** — no dice, no cards, no RNG
- **Full information** — everything visible to both players at all times

## Win Condition

Your king starts as a captured piece in enemy territory. **Rescue your king** by moving any friendly piece onto his hex — or **annihilate** all enemy non-king pieces.

The king can move himself at a steep cost (3 energy), making self-rescue impractical without heavy investment.

## Pieces

| Piece      | Move | Attack     | Cost (mv/atk) | Role |
|------------|------|------------|----------------|------|
| **Pawn**   | 1    | Adjacent   | 1 / 1          | Cheap generalist; energy-efficient workhorse |
| **Scout**  | 3    | —          | 1 / —          | Fast repositioner; threatens king's cell or blocks paths |
| **Warden** | 1    | Range 2    | 2 / 2          | Slow but reaches far; tactical anchor |
| **King**   | 1    | —          | 3 / —          | Effectively frozen; rescue target |

## Terrain

- **🪨 Stones** — impassable; placed symmetrically to shape corridors
- **🌿 Swamps** — passable but cost +1 move step to enter; placed symmetrically to add tactical weight

## Map

Hex grid, radius 4 (61 hexes). Both kings start captured in the opponent's backline. Pieces start in the middle third of the board.

## AI

Single-player supported via a per-player AI toggle. Each side can independently be human or AI, at three difficulty levels:

- **Easy** — greedy one-move lookahead
- **Medium** — minimax 3-ply with alpha-beta pruning
- **Hard** — minimax 5-ply with move ordering

## UI Principles

- **Mobile-first**, playable on desktop with a sidebar layout
- Sidebar holds: title, New Game, AI controls, turn log, piece reference
- All board interaction through clicks — no floating overlays
- Ghost preview on hover for moves; flash animation on piece death
- Turn log with per-faction color coding

## Inspired By

- Chess
- Heroes of Might & Magic III
- Into the Breach
- Hearthstone (energy/mana curve)
