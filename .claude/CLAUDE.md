# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
nvm use                 # switch to Node 24 (.nvmrc)
npm install
npm run dev             # dev server at localhost:5173
npm test -- --run       # run tests once
npm test                # run tests in watch mode
npm run build           # tsc + vite build → dist/
npx tsc --noEmit        # type-check only
```

To run a single test file: `npx vitest run src/engine/hex.test.ts`

## Architecture

Hard split between engine and UI — the engine has zero DOM knowledge, the UI has zero game logic.

### Engine (`src/engine/`)

- **`hex.ts`** — pure axial coordinate math (pointy-top). All spatial operations go here. `key(h)` produces `"q,r"` strings used as Map/Set keys everywhere.
- **`pieces.ts`** — piece type definitions and stat tables (`ENERGY_COSTS`, `MOVE_RANGE`, `ATTACK_RANGE`). The only place to add or tune piece stats.
- **`state.ts`** — `GameState` shape and pure state mutation helpers (`placePiece`, `removePiece`, `spendEnergy`, `recordUse`). All mutations return a new state object — nothing mutates in place.
- **`game.ts`** — public game API: `createInitialState`, `getLegalMoves`, `applyAction`, `endTurn`. All rules live here.

### UI (`src/ui/`)

- **`app.ts`** — entry point. Builds the DOM imperatively, owns `gameState`/`inputState`/`prevState`, drives the render loop via `onChange(newGame, newInput, gameChanged?)`. Manages the auto-end-turn countdown timer (only resets when `gameChanged=true`, not on hover).
- **`board.ts`** — SVG renderer. Maintains a persistent `hexLayer`/`pieceLayer` across renders; reconciles piece elements by ID and animates moves/deaths rather than rebuilding. Call `resetBoardCache()` before clearing the SVG (e.g. on New Game). `renderHUD` takes an optional `countdown: number | null` to render the timer inline.
- **`input.ts`** — translates SVG clicks and mousemove into `onChange` calls. Hover/selection changes pass `gameChanged=false` to avoid triggering the auto-end timer.

### Key invariants

- `GameState.board` is a `Map<string, Piece>` keyed by `"q,r"`. A hex can hold only one piece — `placePiece` overwrites. The rescue check must happen **before** `placePiece` when a piece moves onto the king's hex, or the king is silently overwritten and undetectable.
- Escalating cost: `actionCost(base, timesUsed)` = `base × (timesUsed + 1)`. `usedThisTurn` resets to an empty Map on `endTurn`.
- Win conditions checked in `applyAction`: rescue (non-king lands on own king's hex) after moves; annihilation (all enemy non-king pieces gone) after attacks.
- Enemy king is never a valid attack target — filtered out in `getLegalMoves`.
- Stones (`GameState.stones`) block BFS pathfinding entirely and are symmetric across the board.
