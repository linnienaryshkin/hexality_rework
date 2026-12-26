# PLAN: Engine on BOARD/LOG diffs + NestJS Server

Read first: `AGENTS.md`, `docs/SAD.md`, `docs/GAMEDESIGN.md`, `src/engine/model.ts`, `src/api/*.ts`.

## Current state

| Group | Files | Status |
| ----- | ----- | ------ |
| Docs & deps | `docs/SAD.md`, `package.json` (`zod ^4.6.7`, NestJS `^12.7.6`), `package-lock.json`, `.claude/settings.json` | Ready |
| Shared contracts | `src/api/{engine,users,games,log,errors,routes,index}.ts` | Clean; `_EngineSchemaChecks` passes |
| Engine model | `src/engine/model.ts` | Clean; defines `Board`, `BoardOp`, `Cell`, `BoardPiece`, `Actor`, `GameConfig`, `LogAction`, `LogEntry`, `Write`, `AimedId` |
| Server scaffold | `tsconfig.server.json`, `src/server/{main,app.setup,app.module,health.controller,health.test}.ts`, `src/server/common/*`, `src/server/auth/*` | Step 1 done; `server:build` and 5 smoke tests pass |
| Empty dirs | `src/storage/` | Placeholder only |

All quality gates pass on the current tree (`hex.test.ts`, `log.test.ts`, `eval.test.ts`, `health.test.ts` — 89 tests). The existing engine is still on the old `GameState`/`meta` model.

## Ground rules

- Every step ends green: `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`.
- Engine stays pure: no DOM, no Node APIs, no `Date.now()` / `Math.random()` in rules. Time (`now`), RNG (`rng`), and `config` enter via context.
- Keep `src/engine/model.ts` and `src/api/*.ts` as the source of truth; keep `_EngineSchemaChecks` compiling.
- Do not modify `src/eval/cases/*` expectations to make tests pass — they prove the game rules did not drift.
- AI and Web client get only minimal compile-time shims here; real redesign is Phase 4.
- `npm install` needs network; Node locally is v22 while `.nvmrc` specifies `>=24` (warning only, leave `.nvmrc`).

---

## 1. NestJS scaffold server (Done)

Goal: a minimal, runnable NestJS HTTP server under `src/server/` wired to `src/api/` contracts, with zero game logic yet.

- Installed NestJS runtime/tooling dependencies (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` `^12.7.6`, `reflect-metadata`, `rxjs`; dev: `@nestjs/testing`, `supertest`, `@types/supertest`, `@types/express`, `@types/node`, `tsx`).
- Added `tsconfig.server.json` (extends base config; `ES2022`, `CommonJS`/`node`, `experimentalDecorators`, `emitDecoratorMetadata`, `esModuleInterop`, `outDir: "dist-server"`, excludes `src/web/**` and `src/**/*.test.ts`). Enabled `experimentalDecorators: true` in `tsconfig.json` so `npx tsc --noEmit` also checks server code and tests. Added `dist-server` to `.gitignore`.
- Added `package.json` scripts: `server:dev`, `server:build`, `server:start`.
- Created server skeleton:
  - `src/server/main.ts` — bootstraps Express app with `PORT` and `CORS_ORIGIN`.
  - `src/server/app.setup.ts` — shared setup (`API_PREFIX` `/api/v1`, zero-dep cookie parser, CORS, global exception filter, shutdown hooks).
  - `src/server/app.module.ts` — root module registering `SessionGuard` globally via `APP_GUARD`.
  - `src/server/common/zod.pipe.ts` — `ZodValidationPipe` returning `400 invalid_request` with `issues`.
  - `src/server/common/api-error.ts` — `ApiException` + global `ApiExceptionFilter` mapping errors to `ApiError` / `ERROR_STATUS`.
  - `src/server/common/cookies.ts` — cookie parser middleware + `SESSION_COOKIE`.
  - `src/server/health.controller.ts` — public `GET /api/v1/health` smoke endpoint.
- Auth stub (`src/server/auth/`): `AUTH_PROVIDER` token + `AuthProvider` interface + in-memory `DevAuthProvider`, fail-closed `SessionGuard`, `@Public()`, `@CurrentUser()`. Note: use explicit `@Inject(...)` so DI works under Vitest/esbuild as well as `tsc`.
- Smoke tests in `src/server/health.test.ts` (5/5 passing; binds loopback via supertest).
- `src/api/` and `src/engine/` remain free of NestJS imports.

---

## 2. Adapt engine, build server + engine integration

### 2a. Adapt engine to `Board` / `LogEntry` / `BoardOp`

- Add `src/engine/fold.ts` (`applyOp`, `applyEntry`, `fold` defaulting to `EMPTY_BOARD`, `diffBoards`) and `src/engine/hexes.ts` (`cellAt`, `isPassable`, `blocksLos`, `isSpawnable`, `landingOf`) with unit tests.
- `src/engine/board.ts`: export `standardMap(): Cell[]` (radius-4 grid with plain, stone, crown, and trampoline cells including `to`).
- `src/engine/log.ts`: align constructors with `LogAction` (`cellSpawn`, `pieceSpawn`, `gameStart`, `gameEnd`, `jump`, `manaCollect`, `endTurn`, `resign`, `timeout`, aimed actions).
- `src/engine/actions.ts`: operate on `Board` (hexes/pieces/actors), emit `BoardOp[]` diffs and `Write[]` follow-ups (`by: SYSTEM_ACTOR`). Include `endTurn` (with pickup spawn roll via `ctx.rng`), `resign`, `timeout` (respecting `config.onTimeout`), `cellSpawn`, `pieceSpawn`, `gameStart`, `jump`, `manaCollect`, `gameEnd`.
- `src/engine/engine.ts` / `src/engine/game.ts`:
  - `Context = { config: GameConfig; now: Timestamp; rng: () => number }`.
  - `setup(ctx)` — produces `Write[]` for `standardMap()`, random armies (via `ctx.rng`), and `gameStart`.
  - `write(board, item, ctx)` — validates legality (returns `null` for illegal player input — never logged), applies action + FIFO follow-ups (capped by `MAX_QUEUE_ACTIONS`), returns `{ board, entries }`.
  - `getLegalActions(board, from, config)` and `hasAnyLegalAction(board, config)`.
  - Re-export `fold`, `applyOp`, `applyEntry`, `diffBoards`, `EMPTY_BOARD` from `game.ts`.
- Update `src/eval/shared.ts` to use the new `Board`/`Write`/`setup` API (keep pickups disabled in eval scenarios without adding test-only fields to `GameConfig`, e.g. via RNG returning `0.99`), and add `src/api/contracts.test.ts` verifying JSON round-trips and strict `ClientAction` parsing against real engine logs.
- Add engine invariant test: for real games, `fold(EMPTY_BOARD, entries)` equals the returned `board` at every offset `0..entries.length`.
- Minimal compile-time port of `src/ai/greedy.ts` and `src/web/*` so `npx tsc --noEmit`, `npm run lint`, and `npm test -- --run` (including all `src/eval/cases/*`) pass.

### 2b. Storage & server modules (`src/storage/` + `src/server/`)

- `src/storage/game.store.ts` — storage interface (games, append entries, query by user/invite) + in-memory implementation (`src/storage/memory.game.store.ts`). Keep `board` updated alongside `log` on every write.
- `src/storage/user.store.ts` — storage interface + in-memory implementation for users/sessions.
- `src/server/games/`:
  - `games.service.ts`:
    - `createGame` — creator assigned a random actor (`"1"` or `"2"`), generates 6-char invite code; other actor is `null`.
    - `acceptInvite` — fills the free actor, clears `inviteCode`, writes initial `setup(ctx)` entries (`by: SYSTEM_ACTOR`) into the log, emits `game` + `entry` events.
    - `castAction` — serialized per-game mutex/queue so offsets stay gap-free; checks auth (user → actor), checks `If-Match === board.offset` (`409 stale_log`), runs engine `write` (`422 illegal_action` if rejected, nothing logged), appends entries & updates cached `board`, schedules next deadline, emits SSE events, returns new `board.offset`.
    - `getGame`, `listGames` (cursor pagination), `deleteGame` (only before `gameStart`, by creator), `getInvite`.
  - `clock.service.ts` — tracks `board.turnDeadline` timers per active game; when due, submits `{ by: SYSTEM_ACTOR, action: { id: "timeout", actor } }` through the same serialized write path.
  - `events.service.ts` — in-process pub/sub per game emitting `LOG_EVENTS` (`entry`, `game`) with SSE `id = entry.offset` and heartbeat (`SSE_HEARTBEAT_MS`).
  - `games.controller.ts`, `log.controller.ts`, `invites.controller.ts`, `users.controller.ts` — implement every route in `src/api/routes.ts` using `ZodValidationPipe` and `ApiException`:
    - `GET /games/:gameId/log` supports both `Accept: text/event-stream` (replay from `Last-Event-ID + 1` or `?from`, then live) and `Accept: application/json` (full `Game`).
    - `POST /games/:gameId/log/action` returns `204` + `Log-Offset` header.

Done when: `npx tsc --noEmit`, `tsc -p tsconfig.server.json --noEmit`, `npm run lint`, and `npm test -- --run` all pass.

---

## 3. End-to-end tests: full game via API

Goal: prove a complete multiplayer game runs correctly through the real NestJS HTTP + SSE stack (`@nestjs/testing` + `supertest`).

- Create `src/server/game.e2e.test.ts` (excluded from Vite build; run by Vitest):
  1. **Setup & invite flow**: User A creates a game → gets `inviteCode` and empty log; `GET /invites/:code` previews publicly; User B accepts → both actors assigned, `inviteCode` cleared, `setup` entries written, `board.phase === "playing"`, `board.actorTurn === "1"`.
  2. **SSE & JSON log reads**: Open SSE on `GET /games/:id/log`, verify entries arrive in gap-free offset order with `id: <offset>`; disconnect and reconnect with `Last-Event-ID` and confirm only newer entries replay; confirm `Accept: application/json` returns full `Game` whose `fold(EMPTY_BOARD, game.log)` deep-equals `game.board`.
  3. **Concurrency & validation**:
     - Wrong `If-Match` → `409 stale_log`, log unchanged.
     - Wrong actor's turn / illegal move / extra JSON key → `422 illegal_action` or `400 invalid_request`, log unchanged.
     - Non-participant → `403 forbidden`.
     - Concurrent `POST /games/:id/log/action` with same `If-Match` → exactly one `204`, the other `409 stale_log`.
  4. **Play to completion**:
     - Drive a game through moves, `endTurn`, mana refill/exhaustion, and a win (`regicide`, `crown`, or `resign`) — confirm `204` + `Log-Offset`, live SSE delivery to both players, `board.phase === "ended"`, `board.winner` set, further actions rejected.
  5. **Timeout**: Create a game with short `turnMs` (or controllable fake clock) and verify the system actor writes `timeout` for both `onTimeout: "endTurn"` and `onTimeout: "forfeit"`.
  6. **Game lifecycle guards**: `deleteGame` succeeds before `gameStart` by creator and fails after start or by non-creator; accepting an already-used invite returns `409 invite_unavailable`.

Done when: all e2e scenarios pass deterministically in CI (`npm test -- --run`).

---

## 4. Next iteration plan: AI & Web client (TODO)

Capture scope and follow-up design once steps 1–3 are green — do not implement in this iteration.

- **AI as an API actor**:
  - Run AI player as an actor bound in `game.actors` (extend `ActorUsers` or add an actor-kind union when ready; keep difficulty config in AI module, not `Game`).
  - Trigger AI turns server-side (or via a separate worker) using the same `castAction` / `If-Match` write path and `LogEvent` stream as humans.
  - Decide whether to adapt `src/ai/greedy.ts` to score `Board` directly and support "play vs AI" game creation.
- **Web client**:
  - Typed HTTP + SSE client generated from `src/api/routes.ts`.
  - Auth UI (OAuth Google/GitHub sign-in + `/me` profile).
  - Lobby (create game, game list, invite link preview/accept, delete waiting game).
  - Game screen: subscribe to `GET /games/:id/log` SSE, fold `BoardOp` diffs locally into `Board`, animate one step per `LogEntry`, use engine `getLegalActions` only for previews/overlays, submit via `POST /games/:id/log/action` with `If-Match`.
  - Swap local hotseat mode / offline PWA strategy accordingly (decide whether hotseat uses one user owning both actors).
- **Persistence & deployment (after AI + Web)**:
  - Choose durable DB (replace in-memory stores behind the storage interfaces).
  - Real OAuth provider credentials & cookie/CORS configuration.
  - Dockerfile + hosting + CI workflow update (build/test both client and server).
