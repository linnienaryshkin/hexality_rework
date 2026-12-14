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
npx vitest run src/engine/log.test.ts -t "trampoline"       # by test name substring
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
src/eval/     balance gate: hardcoded scenarios (`scenarios.ts`) that two AIs play out (`scenario.ts`);
              `eval.test.ts` fails if the expected side does not win. May import engine/ and ai/.
src/web/      DOM/SVG rendering, input, sound (imperative, no framework)
docs/         GAMEDESIGN.md (rules), SAD.md (architecture), ART.md
```

### Engine (`src/engine/`)

- `hex.ts` - pure axial coordinate math (pointy-top). All spatial ops go here. `key(h)` yields
  `"q,r"` strings used as Map/Set keys everywhere.
- `pieces.ts` - piece types and the data-driven `PIECE_DEFS`; each piece lists the action ids it can take,
  in click-priority order (walk is last).
- `actions.ts` - `ACTIONS`: the one table of every Action id. Each entry holds its label and, for piece
  actions, `cost`, `range`, `requiresLos`, `overlay`, `target`, `accepts`; plus `run(state, action)`, the
  callback that validates, changes board/meta and returns follow-up Actions. Also `targetsOf` (legal
  targets), `bfsReachable`, `hasLineOfSight`. This is the only place to add or tune an action.
- `state.ts` - `GameState = { board, meta, log, processed }`. `Board` = `{ pieces, stones, pickup }` (data only);
  `Meta` = mana, maxMana, exhaustion, turn, currentPlayer, started, winner, pickup cooldown/drought. Pure
  helpers: `placePiece`, `removePiece`, `pieceAt`, `findPiece` (take a `Board`); `exhaustCost`,
  `exhaustCount` (take a `GameState`). Every helper returns a new value.
- `rules.ts` - numbers of the rules in one place (max mana, pickup, army budget, turn clock, queue cap).
- `army.ts` - army assembly: `randomArmy`, `makePiece`, `START_HEXES`.
- `board.ts` - static layout: `CROWN`, stones, trampoline pairs, board bounds, special hexes.
- `log.ts` - the `Action` union: every Action is `{ id, ...args }` (`melee`, `shoot`, `walk`, `rally`,
  `scare`, `strike`, `swap`, `endTurn`, `pieceSpawn`, `gameStart`, `gameEnd`, `jump`, `manaSpawn`, `manaCollect`). The log is a plain
  list with two operations, `write` (append) and `read(offset)`. `PlayerAction` = what a click writes.
- `engine.ts` - processing: `step` runs the `ACTIONS[id].run` callback of the entry at `state.processed`
  (stale/invalid -> `skipped`) and writes its follow-ups to the log; `drain`, `submit`, `replay`.
  No history is stored: only the log, the `processed` offset and the latest board + meta.
- `game.ts` - public API: `createInitialState`, `getLegalActions`, `applyAction` / `submitAction`
  (write a `PlayerAction` and process), `hasAnyLegalAction`. The end-turn pickup roll happens here
  and its hex is stored in the `endTurn` Action, so replay is deterministic.

### Web client (`src/web/`)

- `app.ts` - entry point; builds DOM imperatively. `gameState` is authoritative and already resolved;
  `shown` is what is on screen. `runAction` applies a `PlayerAction` and `playFrames` plays the frames
  from `framesFor` (`playback.ts`: submits the input, then calls `step` one log entry at a time) one per Action
  (animation, sound, Action Log line), locking input meanwhile. `afterPlayback` then
  starts the clock, AI turn or auto-end-turn timer.
- `describe.ts` - Action Log text per `Frame` (`describeFrame`, `describeWin`, `describeEndTurn`).
- `board.ts` - SVG renderer with persistent `hexLayer`/`pieceLayer`; reconciles pieces by ID and
  animates from the `Frame` passed to `renderBoard(svg, state, opts, frame?)` (walk, trampoline jump,
  death, pickup fade). Call `resetBoardCache()` before clearing the SVG (e.g. New Game).
- `input.ts` - maps SVG clicks/mousemove to `onInput` (selection/hover, no game change) or
  `onAction` (a `PlayerAction` for the app to run).
- `sound.ts` - WebAudio effects (`playWalk`, `playAttack`, ...).

### Key invariants

- Every board change is an `Action`, written to one FIFO queue and processed by `step`/`drain`; the log is
  append-only and `replay` re-runs it from an empty state. Never mutate the board outside an `ACTIONS[id].run` callback. The log is append-only and
  write-only (`write`). Stale or invalid Actions, player input included, are logged and skipped (`run` returns null).
- `GameState.board.pieces` is a `Map<string, Piece>` keyed by `"q,r"`; one piece per hex, `placePiece`
  overwrites. `relocate` checks the destination first; do the same in any new helper.
- Meta (mana, exhaustion, turn, winner, pickup timers) is outside the board and the log; it is updated
  by player Actions by the `run` callbacks in `actions.ts`.
- Resource is **mana** (`meta.mana`, `meta.maxMana` per player, max 6; +1 max per turn). Costs escalate per
  piece: `exhaustCost(base, exhausted)` = `base * (exhausted + 1)`, where `exhausted` is the total
  actions that piece has taken this turn (`exhaustCount`). `exhaustion` resets on `endTurn`.
- A mana pickup spawns randomly on non-special empty hexes; the hex is chosen when ending the turn (`applyAction`) and
  logged as `manaSpawn`. Collecting is the `manaCollect` Action.
- A winner (and `meta.winReason`) is set by `killAt` / `crownWin` in `actions.ts`: a king is killed (regicide), or a king arrives on the Crown hex
  by any means (walk, rally, scare, swap, trampoline). Any piece may stand on the Crown; only a king
  arriving there wins. Kings are otherwise ordinary targets.
- Stones (`GameState.stones`) block BFS pathfinding entirely and are symmetric across the board.
- Invalid player Actions return the state unchanged and spend nothing.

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
- `web/` and `ai/` may import from `engine/`; `engine/` must never import from `web/` or `ai/`.
- `game.ts` re-exports some `board.ts` symbols (e.g. `CROWN`); UI/AI should import via `game.ts`.

### Types

- `strict` mode; avoid `any` and non-null assertions except where the pattern is already used
  (e.g. `action.from!` after a kind check). Prefer narrowing.
- Model finite sets as string-literal unions (`PieceType`, `ActionId`, `PlayerId = 0 | 1`) and
  tables as `Record<Union, T>` so the compiler flags missing entries.
- Use `interface` for object shapes, `type` for unions/aliases. Tuples for fixed pairs
  (`mana: [number, number]`); cast `[...x] as [number, number]` after copying.
- Public engine functions have explicit return types.

### Naming

- Files: lowercase single words (`hex.ts`, `log.ts`); tests are `<name>.test.ts` beside source.
- Functions/variables `camelCase`; types/interfaces `PascalCase`; module constants
  `UPPER_SNAKE_CASE` (`MAX_QUEUE_ACTIONS`, `PIECE_DEFS`, `CROWN`).
- Action constructors are lowercase verbs (`pieceSpawn`, `move`, `kill`, `swap`). Keys are `"q,r"`; piece-action
  keys are `"${pieceId}:${actionId}"`.
- Use `from`/`to` for hexes in actions, `owner`/`player` for `PlayerId`.

### Immutability and purity

- Never mutate `GameState`. Copy `Map`/`Set`/arrays (`new Map(state.board)`) and return
  `{ ...state, ... }`. Add new state transitions as pure helpers in `state.ts`.
- Keep game logic out of `web/`; if the UI needs a derived fact, expose a function from `engine/`.
- Avoid new sources of randomness in the engine; existing `Math.random` use is in setup and pickup
  spawning only. Tests must not depend on random pickups (set `manaPickup: null`).

### Error handling

- The engine does not throw for gameplay: illegal/stale input yields an unchanged state (or `null`
  from `planAction`/`getActionTargets`-style helpers). Follow this pattern; validate, then return.
- Stale Actions must no-op when the board changed instead of throwing. Bound loops with
  `MAX_QUEUE_ACTIONS`.
- Use `T | null` (not `undefined`) for "not found" results of explicit lookups like `findPiece`;
  `Map.get` results may be `undefined`.

### Comments

- Brief doc comments for non-obvious rules/invariants (see `log.ts`); no noisy line comments.
  Link to `docs/GAMEDESIGN.md` anchors when a rule is documented there.

## Testing

- Vitest (`describe`/`it`/`expect` imported from `"vitest"`), engine tests in `src/engine/*.test.ts`, balance scenarios in `src/eval/eval.test.ts`.
  A failing balance scenario means a rule number (cost, range, ...) needs tuning: fix the engine,
  do not edit the expectation to pass. It runs in `npm test -- --run`, so it is a quality gate.
- Build scenarios with a local helper that creates an empty board and `pieceSpawn`s pieces through `enqueue`
  (see `stateWith` in `log.test.ts`), so `replay(log)` matches the board. Check that invariant after
  player Actions. Park kings far away so regicide/Crown wins don't interfere.
- When changing piece stats or action priority, update/extend `priority.test.ts` and `log.test.ts`.
- Any new rule or action should come with an engine test; UI code is not unit-tested.

## Adding a new action or piece

1. Add the id to the `Action` union in `log.ts` (and `AimedId` there if a piece aims it; `PieceType` in `pieces.ts` for a new piece).
2. Add one entry to `ACTIONS` in `actions.ts`: label, stats (`cost`, `range`, ...) if a piece can take it, and `run`.
3. List the id in the `actions` of the pieces that have it, in priority order (`PIECE_DEFS`).
4. Add sounds/overlays in `web/` only if a new `OverlayKind` is introduced; update the AI evaluation
   in `ai/greedy.ts` if scoring should change.
5. Update `docs/GAMEDESIGN.md`, add tests, run all quality gates.
