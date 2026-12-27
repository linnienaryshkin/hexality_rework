# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Quick Start

Requires Node >= 24 (run `nvm use` first).

```bash
npm install
npm run dev        # Vite dev server at localhost:5173
npm test           # Vitest in watch mode
npm test -- --run  # Run all tests once (use in agents/CI)
npm run lint       # ESLint + prettier check
npm run format     # Auto-format code
npx tsc --noEmit   # Type-check only
npm run build      # Compile to dist/
```

### Running specific tests

```bash
npx vitest run src/engine/hex.test.ts              # single file
npx vitest run src/engine -t "walk action"         # by name substring
npx vitest run src/eval --reporter=verbose         # balance scenarios
```

### Pre-commit hooks and quality gates

The husky pre-commit hook runs `lint-staged`, type-check, and the full test suite. CI (`.github/workflows/deploy.yml`) enforces the same gates:

1. `npx tsc --noEmit`
2. `npm run lint`
3. `npm test -- --run`

Never bypass with `--no-verify`. Before finishing any task, run all three gates locally.

## Project Overview

**Hexality** is a turn-based hex-board strategy game built with TypeScript/Vite. The codebase is organized by module responsibility:

- **Engine** (`src/engine/`): Pure game rules, zero DOM/side effects. The source of truth. Exports via `@engine` path alias.
- **Server** (`src/server/`): NestJS API, DTOs, storage interfaces. Exports via `@server` path alias.
  - `dto/`: HTTP request/response schemas and types (Zod, shared with clients).
  - `games/`, `auth/`, `common/`: NestJS modules and services.
- **Storage** (`src/storage/`): Storage interfaces and in-memory implementations.
- **UI** (`src/web/`): SVG/imperative DOM rendering, input, sound. Uses engine API only.
- **AI** (`src/ai/`): Minimax-style greedy evaluator (depths 1/2/3).
- **Eval** (`src/eval/`): Balance gate—hardcoded scenarios that two AIs play to verify game balance.

Documentation: `docs/GAMEDESIGN.md` (rules), `docs/SAD.md` (architecture), `docs/ART.md` (art direction).

## Module Exports

Clear boundaries: each module owns its types, nothing is re-exported cross-module.

- **`@engine`** — Engine types and functions only. Import engine types from here: `Board`, `LogEntry`, `Actor`, `Hex`, `LogAction`, `createGame`, `write`, `fold`, `getLegalActions`, action constructors (`act`, `endTurn`, `resign`, etc.).

- **`@server`** — HTTP DTOs (Zod schemas + types) and server-specific types. Import from here for: HTTP contracts (`ClientAction`, routes), user/game types (`UserId`, `PublicUser`, `GameSummary`, `GameId`, `CreateGame`), error types (`ErrorCode`, `ApiError`, `ApiException`).

- **Storage** (`src/storage/`) — Storage interfaces and implementations. Imported directly (no alias). Clean separation: interfaces (`GameStore`, `UserStore`) are in `.ts`, in-memory impls in `memory.*.ts`.

**Within modules**: use relative imports. **Cross-module**: use `@engine` or `@server` paths. Never import internal modules (e.g., don't do `import ... from "@engine/actions"`).

## Architecture

### Engine (`src/engine/`)

The engine is a pure library that processes actions and maintains the game log and board state. Key files:

- **`hex.ts`** — Axial coordinate math (pointy-top). All spatial ops here. Keys are `"q,r"` strings.
- **`log.ts`** — Action union (all action types: `walk`, `melee`, `shoot`, `pull`, `scare`, `strike`, `swap`, `endTurn`, `pieceSpawn`, `gameStart`, `gameEnd`, `jump`, `manaSpawn`, `manaCollect`). Append-only log with `write`/`read` ops. `PlayerAction` = what a click inputs.
- **`pieces.ts`** — Piece types and `PIECE_DEFS` (data-driven; lists action ids in click-priority order).
- **`actions.ts`** — `ACTIONS` table: every action id, its label, stats (`cost`, `range`, `requiresLos`, `overlay`, `target`, `accepts`), and `run(state, action)` callback. This is the only place to add/tune actions. Also has helpers: `targetsOf`, `bfsReachable`, `hasLineOfSight`.
- **`state.ts`** — `GameState = { board, meta, log, processed }`. Board holds pieces, stones, pickup data. Meta holds mana, exhaustion, turn, winner, timers. Pure helpers: `placePiece`, `removePiece`, `pieceAt`, `findPiece` (take Board); `exhaustCost`, `exhaustCount` (take GameState). All helpers return new values, never mutate.
- **`rules.ts`** — Rule numbers (max mana, pickup rolls, army budget, turn clock, queue cap).
- **`army.ts`** — Army assembly: `randomArmy`, `makePiece`, `START_HEXES`.
- **`board.ts`** — Static layout: `CROWN`, stones, trampolines, board bounds, special hexes.
- **`engine.ts`** — Processing loop: `step` runs the callback at `state.processed`, writes follow-ups to log; `drain`, `submit`, `replay`. No history stored; only log, offset, latest board + meta.
- **`game.ts`** — Public API: `createInitialState`, `getLegalActions`, `applyAction`/`submitAction`, `hasAnyLegalAction`. Pickup roll happens here, logged to `endTurn` for deterministic replay.

### Web client (`src/web/`)

- **`app.ts`** — Entry point. `gameState` is authoritative; `shown` is on-screen. `runAction` applies a `PlayerAction`, `playFrames` plays frames from `playback.ts` (submits input, then `step` one log entry at a time).
- **`board.ts`** — SVG renderer with persistent `hexLayer`/`pieceLayer`. Reconciles pieces by ID and animates (walk, trampoline jump, death, pickup fade) from a `Frame`. Call `resetBoardCache()` when clearing.
- **`input.ts`** — Maps SVG clicks/mousemove to `onInput` (selection/hover) or `onAction` (a `PlayerAction`).
- **`describe.ts`** — Action Log text: `describeFrame`, `describeWin`, `describeEndTurn`.
- **`sound.ts`** — WebAudio effects.
- **`playback.ts`** — Converts an action into animated `Frame`s.

### Key invariants

- **Action log is append-only**: every board change is an `Action`, written to FIFO queue, processed by `step`. `replay(log)` re-runs from empty board to match any point in time.
- **Never mutate GameState**: always copy (`new Map(...)`) and return `{ ...state, ... }`.
- **One piece per hex**: `GameState.board.pieces` is `Map<"q,r", Piece>`. Check destination before moving.
- **Meta is separate**: mana, exhaustion, turn, winner, timers live outside board/log and are updated by `run` callbacks in `actions.ts`.
- **Mana cost escalates by exhaustion**: `exhaustCost(base, exhausted) = base * (exhausted + 1)`. Resets on `endTurn`.
- **Pickup spawning is deterministic**: hex chosen when ending turn, logged as `manaSpawn`. Tests override with `manaPickup: null`.
- **Invalid input no-ops**: illegal/stale actions return state unchanged, spend nothing, are logged as `skipped`.

## Code Style

Prettier (`npm run format`) is enforced via ESLint:

- Double quotes, semicolons, 2-space indent, `printWidth` 100, trailing commas `es5`.
- Unused vars/args error unless prefixed with `_`. `tsc` enforces `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`.

### Imports

- ES modules, relative paths, no extensions: `"./hex"`, `"../engine/game"`. No path aliases.
- Prefer `import type { ... }` for type-only imports.
- `web/` and `ai/` may import from `engine/`; `engine/` must never import from `web/` or `ai/`.
- `game.ts` re-exports board symbols (`CROWN`, etc.); UI/AI import via `game.ts`.

### Types

- Strict TypeScript mode. Avoid `any`; prefer narrowing.
- Finite sets as string-literal unions (`PieceType`, `ActionId`, `PlayerId = 0 | 1`).
- Tables as `Record<Union, T>` so compiler flags missing entries.
- Use `interface` for object shapes, `type` for unions. Tuples for pairs; cast with `as [number, number]` after copying.
- Public engine functions have explicit return types.

### Naming

- Files: lowercase single words (`hex.ts`, `log.ts`). Tests: `name.test.ts` beside source.
- Functions/variables: `camelCase`. Types/interfaces: `PascalCase`. Constants: `UPPER_SNAKE_CASE`.
- Action ids: lowercase verbs (`melee`, `shoot`, `walk`, `pull`, `scare`, `strike`, `swap`).
- Hex keys: `"q,r"`. Piece-action keys: `"${pieceId}:${actionId}"`.
- Use `from`/`to` for hexes, `owner`/`player` for `PlayerId`.

### Error handling

- Engine does not throw for gameplay. Illegal/stale input → unchanged state or `null` from helpers.
- Stale actions must no-op when board changed, not throw.
- Bound loops with `MAX_QUEUE_ACTIONS`.
- Use `T | null` (not `undefined`) for "not found" results like `findPiece`.

### Comments

Brief doc comments for non-obvious rules/invariants (see `log.ts`). Link to `docs/GAMEDESIGN.md` anchors when a rule is documented. No noisy line comments.

## Testing

Vitest engine tests in `src/engine/*.test.ts`. Balance scenarios in `src/eval/eval.test.ts` — a failing scenario means a rule number needs tuning (fix engine, don't edit expectation).

Build scenarios with helpers like `stateWith` (see `log.test.ts`) that create empty board and `pieceSpawn` through `enqueue`, so `replay(log)` matches the board.

## Adding a new action or piece

1. Add id to `Action` union in `log.ts` (and `AimedId` if aimed; `PieceType` if new piece).
2. Add entry to `ACTIONS` in `actions.ts`: label, stats, `run` callback.
3. List id in piece's `actions` in `PIECE_DEFS`, in priority order.
4. Add sounds/overlays in `web/` only if new `OverlayKind`; update AI scoring in `ai/greedy.ts` if needed.
5. Update `docs/GAMEDESIGN.md`, add tests, run quality gates.

## Server (NestJS)

The server is under development. It runs the engine on the server side to validate actions, maintains game state, and streams to clients.

- **`src/server/main.ts`** — Entry point. NestJS app setup.
- Run dev: `npm run server:dev` (watches with tsx).
- Build: `npm run server:build` → `dist-server/` with `tsconfig.server.json`.
- Start built server: `npm run server:start`.

Contracts (Zod schemas) live in `src/api/` and are shared between server and clients.

## Deployment

Deployments are automatic on push to `main` via GitHub Actions (`.github/workflows/deploy.yml`):

1. Quality gates (tsc, lint, vitest).
2. Build (`npm run build` → `dist/`).
3. Deploy to GitHub Pages via `actions/deploy-pages@v4`.

The site is served at `https://hexality.linnienaryshkin.net/` (custom domain via AWS Route 53 CNAME). `public/CNAME` must stay in the repo so the mapping survives deployments.
