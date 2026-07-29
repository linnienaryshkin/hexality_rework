# Software Architecture

## Stack

- **Language**: TypeScript
- **Rendering**: SVG (inline, no canvas)
- **Framework**: None — vanilla TS + DOM
- **Build**: TBD (Vite is the likely candidate)
- **Testing**: TBD

No framework to start. Reconsider once the core loop is working and we know what state management complexity actually looks like.

## Layers

```
src/
  engine/         # Pure logic — no DOM, fully testable in isolation
    hex.ts        # Hex coordinate math (axial coords, neighbors, distance, range)
    pieces.ts     # Piece definitions: move patterns, attack patterns, energy costs
    state.ts      # Board state, energy, turn counter, win condition
    game.ts       # Public API: getLegalMoves(), applyAction(), checkWin()

  ui/             # Rendering and input — calls engine, never owns game logic
    board.ts      # SVG hex grid renderer
    input.ts      # Tap/click → action translation (mobile-first hit targets)
    app.ts        # Main loop: owns state, drives render on state change
```

The engine has zero knowledge of the UI. The UI has zero game logic.

## Hex Coordinate System

Axial coordinates (q, r) on a flat-top or pointy-top hex grid. All neighbor lookups, distance calculations, and range queries live in `hex.ts` and are pure functions.

Reference: [redblobgames.com/grids/hexagons](https://www.redblobgames.com/grids/hexagons/)

## Game Loop

```
user input
  → input.ts translates to Action
  → game.ts validates + applies Action to State
  → app.ts receives new State
  → board.ts re-renders SVG
```

State is immutable per turn — each `applyAction()` returns a new State snapshot. No mutation in place.

## Energy System

- Each player starts with 1 energy on turn 1
- Gains +1 energy per turn (Hearthstone-style curve), up to a cap (TBD)
- Every action (move, attack) costs energy — costs defined per piece type
- Unspent energy does not carry over

## Piece Action Costs (starting values, tunable)

| Piece | Move | Attack |
| ------- | ------ | -------- |
| Soldier | 1 | 1 |
| Scout | 1 | — |
| Warden | 2 | 2 |

King move costs significantly more (TBD — likely 3+).

## Open Questions

- Energy cap per turn
- King energy cost
- Map size and shape
- Starting layout (piece count, king prison cell position)
- Build tooling (leaning Vite)
- Test runner (leaning Vitest — pairs naturally with Vite)
