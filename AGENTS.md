# AGENTS.md

Guidance for agentic coding agents working in this repository (Hexality: a two-player hex-board
strategy game in TypeScript, built with Vite, tested with Vitest, deployed to GitHub Pages).

No Cursor rules (`.cursor/rules/`, `.cursorrules`) or Copilot rules (`.github/copilot-instructions.md`)
exist in this repo. This file is the single source of agent guidance.

## Commands

Requires Node >= 24 (`.nvmrc`). Run `nvm use` first.

```bash
npm install
npm run dev                  # Vite dev server at localhost:5173
npm run build                # tsc + vite build -> dist/
npm run preview              # serve the built dist/
npx tsc --noEmit             # type-check only (strict mode)
npm run lint                 # eslint src (includes prettier as an error rule)
npm run format               # prettier --write src
npm test                     # vitest in watch mode
npm test -- --run            # run all tests once (use this in agents/CI)
```

### Running a single test

```bash
npx vitest run src/engine/hex.test.ts                         # one file
npx vitest run src/engine/stack.test.ts -t "trampoline"       # by test name substring
npx vitest run src/engine --reporter=verbose                  # a directory, verbose
```

### Quality gates (run before finishing a task)

CI (`.github/workflows/deploy.yml`) and the husky pre-commit hook enforce the same checks:

1. `npx tsc --noEmit`
2. `npm run lint`
3. `npm test -- --run`

The pre-commit hook runs `lint-staged` (`eslint --fix` + `prettier --write` on `*.ts`), then
`tsc --noEmit`, then the full test suite. Never bypass hooks with `--no-verify`.

## Architecture

Hard split: the engine has zero DOM knowledge, the UI has zero game logic.

```
src/engine/   pure game rules (no DOM, no side effects except Math.random in setup/endTurn)
src/ai/       greedy.ts - minimax-style AI (easy/medium/hard depth 1/2/3), uses engine API only
src/ui/       DOM/SVG rendering, input, sound (imperative, no framework)
docs/         GAMEDESIGN.md (rules), SAD.md (architecture), ART.md
```

### Engine (`src/engine/`)

- `hex.ts` - pure axial coordinate math (pointy-top). All spatial ops go here. `key(h)` yields
  `"q,r"` strings used as Map/Set keys everywhere.
- `pieces.ts` - piece/action types and the data-driven `PIECE_DEFS`. Each `ActionDef` has
  `cost`, `range`, `requiresLos`, `overlay`, `targetFilter`, `effect`. This is the only place to
  add or tune piece stats. The `actions` list order IS the click priority (walk is last).
- `state.ts` - `GameState` and pure helpers (`placePiece`, `removePiece`, `pieceAt`, `findPiece`,
  `spendMana`, `recordExhaustion`, `exhaustFor`, `exhaustCount`). Every helper returns a new state.
- `map.ts` - static layout: `CROWN`, stones, trampoline pairs, board bounds, special hexes.
- `stack.ts` - the Action Stack. Actions resolve by pushing `Effect`s (`arrive`, `kill`, `swap`,
  `collect`, `win`) on a LIFO stack; effects may push follow-ups. Effects are lazy (re-check the
  board when popped; silently no-op if stale). Resolution halts once a winner is set and is capped
  by `MAX_STACK_EFFECTS`.
- `actions.ts` - `ACTION_TARGETS` (target generation per `ActionId`), `bfsReachable`,
  `hasLineOfSight`, and `planAction` (action -> initial effects).
- `game.ts` - public API: `createInitialState`, `getLegalActions`, `applyAction`,
  `applyActionWithEvents`, `endTurn`, `hasAnyLegalAction`. Rules live here.

### UI (`src/ui/`)

- `app.ts` - entry point; builds DOM imperatively, owns `gameState`/`inputState`/`prevState`, drives
  rendering through `onChange(newGame, newInput, gameChanged?)`, runs the auto-end-turn countdown
  (resets only when `gameChanged=true`, never on hover).
- `board.ts` - SVG renderer with persistent `hexLayer`/`pieceLayer`; reconciles pieces by ID and
  animates walks/deaths instead of rebuilding. Call `resetBoardCache()` before clearing the SVG
  (e.g. New Game). `renderHUD` takes `countdown: number | null`.
- `input.ts` - maps SVG clicks/mousemove to `onChange`. Hover/selection changes pass
  `gameChanged=false`.
- `sound.ts` - WebAudio effects (`playWalk`, `playAttack`, ...).

### Key invariants

- `GameState.board` is a `Map<string, Piece>` keyed by `"q,r"`; one piece per hex, `placePiece`
  overwrites. Check for anything on the destination (e.g. a king) **before** calling `placePiece`.
- Resource is **mana** (`mana`, `maxMana` per player, max 6; +1 max per turn). Costs escalate per
  piece: `exhaustCost(base, exhausted)` = `base * (exhausted + 1)`, where `exhausted` is the total
  actions that piece has taken this turn (`exhaustCount`). `exhaustion` resets on `endTurn`.
- A mana pickup spawns randomly on non-special empty hexes; collecting is the `collect` effect.
- Win conditions are `win` effects: a king is killed (regicide), or a king arrives on the Crown hex
  by any means (walk, rally, scare, swap, trampoline). Any piece may stand on the Crown; only a king
  arriving there wins. Kings are otherwise ordinary targets.
- Stones (`GameState.stones`) block BFS pathfinding entirely and are symmetric across the board.
- Invalid actions return the state unchanged and spend nothing.

## Code Style

Formatting is enforced by Prettier (`.prettierrc.json`) via ESLint; just run `npm run format`.

- Double quotes, semicolons, 2-space indent, `printWidth` 100, trailing commas `es5`
  (no trailing comma after function parameters).
- ESLint: `typescript-eslint` recommended + `prettier/prettier` as error. Unused vars/args are
  errors unless prefixed with `_`. `tsc` also enforces `noUnusedLocals`, `noUnusedParameters`,
  `noFallthroughCasesInSwitch`.

### Imports

- ES modules, relative paths, no file extensions (`"./hex"`, `"../engine/game"`). No path aliases.
- Use `import type { ... }` for type-only imports (preferred in new code). Value and type imports
  from the same module may be on separate lines (see `state.ts`).
- Order: sibling/parent engine imports first; no enforced sorting, keep groups tidy.
- `ui/` and `ai/` may import from `engine/`; `engine/` must never import from `ui/` or `ai/`.
- `game.ts` re-exports some `map.ts` symbols (e.g. `CROWN`); UI/AI should import via `game.ts`.

### Types

- `strict` mode; avoid `any` and non-null assertions except where the pattern is already used
  (e.g. `action.from!` after a kind check). Prefer narrowing.
- Model finite sets as string-literal unions (`PieceType`, `ActionId`, `PlayerId = 0 | 1`) and
  tables as `Record<Union, T>` so the compiler flags missing entries.
- Use `interface` for object shapes, `type` for unions/aliases. Tuples for fixed pairs
  (`mana: [number, number]`); cast `[...x] as [number, number]` after copying.
- Public engine functions have explicit return types.

### Naming

- Files: lowercase single words (`hex.ts`, `stack.ts`); tests are `<name>.test.ts` beside source.
- Functions/variables `camelCase`; types/interfaces `PascalCase`; module constants
  `UPPER_SNAKE_CASE` (`MAX_STACK_EFFECTS`, `PIECE_DEFS`, `CROWN`).
- Effect constructors are lowercase verbs (`arrive`, `kill`, `swap`). Keys are `"q,r"`; piece-action
  keys are `"${pieceId}:${actionId}"`.
- Use `from`/`to` for hexes in actions, `owner`/`player` for `PlayerId`.

### Immutability and purity

- Never mutate `GameState`. Copy `Map`/`Set`/arrays (`new Map(state.board)`) and return
  `{ ...state, ... }`. Add new state transitions as pure helpers in `state.ts`.
- Keep game logic out of `ui/`; if the UI needs a derived fact, expose a function from `engine/`.
- Avoid new sources of randomness in the engine; existing `Math.random` use is in setup and pickup
  spawning only. Tests must not depend on random pickups (set `manaPickup: null`).

### Error handling

- The engine does not throw for gameplay: illegal/stale input yields an unchanged state (or `null`
  from `planAction`/`getActionTargets`-style helpers). Follow this pattern; validate, then return.
- Lazy effects must no-op when the board changed instead of throwing. Bound loops with
  `MAX_STACK_EFFECTS`.
- Use `T | null` (not `undefined`) for "not found" results of explicit lookups like `findPiece`;
  `Map.get` results may be `undefined`.

### Comments

- Brief doc comments for non-obvious rules/invariants (see `stack.ts`); no noisy line comments.
  Link to `docs/GAMEDESIGN.md` anchors when a rule is documented there.

## Testing

- Vitest (`describe`/`it`/`expect` imported from `"vitest"`), tests only in `src/engine/*.test.ts`.
- Build scenarios with a local helper that starts from `createInitialState()` and overrides `board`,
  `mana`, `maxMana`, `stones`, `manaPickup` (see `stateWith` in `stack.test.ts`). Park kings far
  away so regicide/Crown wins don't interfere.
- When changing piece stats or action priority, update/extend `priority.test.ts` and `stack.test.ts`.
- Any new rule or action should come with an engine test; UI code is not unit-tested.

## Adding a new action or piece

1. Add the `ActionId` (and `ACTION_LABELS` entry) / `PieceType` in `pieces.ts`; define its
   `ActionDef` in `PIECE_DEFS` in priority order.
2. Add target generation to `ACTION_TARGETS` and effect planning to `planAction` in `actions.ts`.
3. Add any new effect kind to `Effect` and its resolver in `stack.ts`.
4. Add sounds/overlays in `ui/` only if a new `OverlayKind` is introduced; update the AI evaluation
   in `ai/greedy.ts` if scoring should change.
5. Update `docs/GAMEDESIGN.md`, add tests, run all quality gates.
