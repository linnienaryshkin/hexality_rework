# Software Architecture Document

## Stack

- **Language**: TypeScript
- **Rendering**: SVG (inline, no canvas)
- **Framework**: None — vanilla TS + DOM
- **Build**: Vite
- **Testing**: Vitest

## Layers

```
src/
  engine/         # Pure logic — no DOM, fully testable in isolation
    hex.ts        # Hex coordinate math (axial coords, neighbors, distance, range)
    pieces.ts     # Piece definitions: types, move/attack ranges, energy costs
    state.ts      # GameState shape and pure mutation helpers (all return new state)
    game.ts       # Public API: createInitialState, getLegalMoves, applyAction, endTurn

  ai/             # AI players — pure logic, no DOM
    greedy.ts     # Minimax with alpha-beta pruning; difficulty Easy/Medium/Hard (depth 1/3/5)

  ui/             # Rendering and input — calls engine and ai, owns no game logic
    app.ts        # Entry point: owns gameState/inputState, drives render loop, AI scheduling
    board.ts      # SVG renderer: hex grid, pieces, ghost preview, death animations, HUD
    input.ts      # SVG click/mousemove → Action translation
```

The engine and AI have zero DOM knowledge. The UI has zero game logic.

## Hex Coordinate System

Axial coordinates (q, r), pointy-top. All neighbor lookups, distance calculations, and range queries live in `hex.ts` as pure functions. `key(h)` produces `"q,r"` strings used as Map/Set keys everywhere.

Reference: [redblobgames.com/grids/hexagons](https://www.redblobgames.com/grids/hexagons/)

## Game Loop

```
user input / AI step
  → input.ts or ai/greedy.ts produces an Action
  → game.ts validates + applies Action → new GameState
  → app.ts receives new state
  → board.ts reconciles SVG (animates moves, flashes deaths, ghost preview)
```

State is immutable — each `applyAction()` returns a new snapshot.

## Terrain

- **Stones** (`GameState.stones`): impassable hexes; BFS skips them entirely. Symmetric placement.
- **Swamps** (`GameState.swamps`): traversable but cost 2 steps to enter (Dijkstra BFS). Symmetric placement.

## Energy System

- Each player starts with 1 energy on turn 1
- Gains +1 per turn, capped at 10
- Every action costs energy; unspent energy does not carry over
- Escalating cost: `actionCost(base, timesUsed)` = `base × (timesUsed + 1)` within a turn

## Piece Stats

| Piece  | Move | Attack range | Move cost | Attack cost |
|--------|------|--------------|-----------|-------------|
| Pawn   | 1    | adjacent     | 1         | 1           |
| Scout  | 3    | —            | 1         | —           |
| Warden | 1    | 2            | 2         | 2           |
| King   | 1    | —            | 3         | —           |

## Win Conditions

Checked in `applyAction`:

- **Rescue**: a non-king piece moves onto the hex occupied by its own king
- **Annihilation**: all enemy non-king pieces are destroyed

## AI

`src/ai/greedy.ts` implements minimax with alpha-beta pruning.

- **Easy** (depth 1): greedy one-ply — scores each move, picks best
- **Medium** (depth 3): minimax, considers opponent's best reply
- **Hard** (depth 5): same + move ordering (attacks first) for better pruning

Each player can be independently set to human or AI, with separate difficulty.

## UI Layout

Two-column desktop layout (sidebar left, board right); single-column on mobile (≤640px via CSS media query). Responsive classes in `index.html`; inline styles only for dynamic values (colors, positions).
