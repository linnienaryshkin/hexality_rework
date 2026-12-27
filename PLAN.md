# PLAN: Engine on BOARD/LOG diffs + NestJS Server

Read first: `AGENTS.md`, `docs/SAD.md`, `docs/GAMEDESIGN.md`, `src/engine/model.ts`, `src/api/*.ts`.

## Current state

| Group | Files | Status |
| ----- | ----- | ------ |
| Docs & deps | `docs/SAD.md`, `package.json` (`zod ^4.6.7`, NestJS `^12.7.6`), `package-lock.json`, `.claude/settings.json` | Ready |
| Shared contracts | `src/api/{engine,users,games,log,errors,routes,index}.ts`, `src/api/contracts.test.ts` | Step 2 done; `GameStatus` (`waiting`/`active`/`finished`/`cancelled`), `InvitePreview.actor`, `_EngineSchemaChecks` and contract tests pass |
| Engine | `src/engine/{model,fold,hexes,board,log,pieces,army,actions,engine,game,state,hex,rules}.ts` + tests | Step 2 done; pure `Board`/`LogEntry`/`BoardOp` API, `GAME_ACTOR`, fold invariant verified |
| AI, eval, web shims | `src/ai/greedy.ts`, `src/eval/shared.ts`, `src/web/{app,board,describe,input,playback}.ts` | Ported; all 19/19 `eval.test.ts` cases and Vite build pass |
| Storage | `src/storage/{game.store,memory.game.store,user.store,memory.user.store}.ts` | Step 2 done; in-memory stores with explicit `InviteRecord` (`actor` + `status`) and soft cancel |
| Server | `tsconfig.server.json`, `src/server/{main,app.setup,app.module,health.controller,health.test}.ts`, `src/server/common/*`, `src/server/auth/*`, `src/server/games/*` | Step 2 done; all game/log/invite/me routes, decoupled `inviteAccepted` handler, clock, SSE |

All quality gates pass on the current tree (`hex.test.ts`, `fold.test.ts`, `log.test.ts`, `eval.test.ts`, `contracts.test.ts`, `games.service.test.ts`, `health.test.ts` — 85 tests).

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

## 2. Adapt engine, build server + engine integration (Done)

### 2a. Adapt engine to `Board` / `LogEntry` / `BoardOp`

- Added `src/engine/fold.ts` (`applyOp`, `applyEntry`, `fold` defaulting to `EMPTY_BOARD`, `diffBoards`) and `src/engine/hexes.ts` (`cellAt`, `isOnMap`, `isPassable`, `blocksLos`, `isSpawnable`, `landingOf`, `pieceAt`, `manaAt`, `hasManaPickup`) with unit tests (`src/engine/fold.test.ts`).
- Renamed `SYSTEM_ACTOR` → `GAME_ACTOR` across `src/engine/`, `src/eval/`, and `src/server/`.
- `src/engine/board.ts`: exported `standardMap(): Cell[]` (radius-4 grid with `plain`, `stone`, `crown`, and `trampoline` cells including `to`).
- `src/engine/log.ts`, `src/engine/pieces.ts`, `src/engine/army.ts`, `src/engine/state.ts`: aligned constructors and helpers with `LogAction`, `BoardPiece`, `ActorId`, and `GameConfig`.
- `src/engine/actions.ts`: operates on `Board` (hexes/pieces/actors), emits `BoardOp[]` diffs and `Write[]` follow-ups (`by: GAME_ACTOR`), shares `isValidTarget` between `targetsOf` and `paid`. Includes `endTurn` (with pickup spawn roll via `ctx.rng`), `resign`, `timeout` (respecting `config.onTimeout`), `cellSpawn`, `pieceSpawn`, `gameStart`, `jump`, `manaCollect`, and `gameEnd`.
- `src/engine/engine.ts` / `src/engine/game.ts`:
  - `Context = { config: GameConfig; now: Timestamp; rng: () => number }`.
  - `setup(ctx)` — produces `Write[]` for `standardMap()`, random armies (via `ctx.rng`), and `gameStart`. `createGame(ctx)` runs `setup(ctx)` from `EMPTY_BOARD`.
  - `write(board, item, ctx)` — validates legality (returns `null` for illegal root input — never logged), applies action + FIFO follow-ups (capped by `MAX_QUEUE_ACTIONS`, prioritizing `gameEnd`), returns `{ board, entries }`.
  - `getLegalActions(board, from, config)` and `hasAnyLegalAction(board, config)`.
  - Re-exports `fold`, `applyOp`, `applyEntry`, `diffBoards`, `EMPTY_BOARD`, `GAME_ACTOR`, and hex helpers from `game.ts`.
- Updated `src/eval/shared.ts` to use `Board`/`Write`/`standardMap` (crown + trampolines, no stones; pickups disabled via cooldown + `rng: () => 0.99`), added `src/api/contracts.test.ts`, updated `src/engine/log.test.ts` (including `resign`, `timeout`, target validation, and trampoline loop cap), and added `src/engine/fold.test.ts` (full `fold(EMPTY_BOARD, entries)` invariant at every offset `0..entries.length`).
- Ported `src/ai/greedy.ts` and `src/web/*` cleanly to the new `Board` API; `npx tsc --noEmit`, `npm run lint`, `npm run build`, and all 19/19 `src/eval/cases/*` pass without modifying case expectations.

### 2b. Storage & server modules (`src/storage/` + `src/server/`)

- Added `GameStatus` (`"waiting" | "active" | "finished" | "cancelled"`) to `GameSummary` / `Game` and `actor: ActorId` to `InvitePreview` in `src/api/games.ts`.
- `src/storage/game.store.ts` + `src/storage/memory.game.store.ts`: stores games (keeping `board` and `status` updated alongside `log`), explicit `InviteRecord` entries (`{ code, gameId, actor, status }`), invite cancellation on soft delete, and `listActiveWithDeadline`.
- `src/storage/user.store.ts` + `src/storage/memory.user.store.ts`: user profile storage interface + in-memory implementation.
- `src/server/games/`:
  - `events.service.ts`: in-process pub/sub per game emitting SSE `LOG_EVENTS` (`entry`, `game`) plus internal `inviteAccepted` domain events (`onInviteAccepted` / `emitInviteAccepted`).
  - `clock.service.ts`: tracks `board.turnDeadline` timers per active game (cleaned up on module destroy); when due, submits `{ by: GAME_ACTOR, action: { id: "timeout", actor } }` through the serialized write path.
  - `games.service.ts`:
    - `createGame` — creator assigned a random actor (`"1"` or `"2"`), creates `status: "waiting"` game and an explicit 6-char invite bound to the unassigned `actor`.
    - `getInvite` — returns `InvitePreview` including the specific `actor` seat to join as (`404` when missing or not open).
    - `acceptInvite` — only accepts the invite for its specific `invite.actor`, marks the invite `"accepted"`, clears `inviteCode`, emits SSE `game`, and emits internal `inviteAccepted` after releasing its per-game lock.
    - `handleInviteAccepted` — registered on `inviteAccepted` in `onModuleInit`; checks start conditions (`status === "waiting"`, `board.phase === "setup"`, empty log, all actors filled), runs `setup(ctx)`, calls `gameStore.appendEntries(..., "active")`, schedules the clock, and emits `game` + `entry` SSE events.
    - `castAction` — serialized per-game mutex/queue; checks participant auth, `If-Match === board.offset` (`409 stale_log`), `status === "active"` / `board.phase === "playing"` (`409 wrong_phase`), runs engine `write` (`422 illegal_action` if rejected, nothing logged), appends entries & updates cached `board` (transitioning `status` to `"finished"` when `board.phase === "ended"`), schedules/cancels clock, emits SSE events, returns new `board.offset`.
    - `getGame`, `listGames` (cursor pagination), `deleteGame` (soft delete: creator-only while `status === "waiting"`, cancels open invites, sets `status: "cancelled"` and `inviteCode: null`, emits `game` event).
  - `games.controller.ts`, `log.controller.ts`, `invites.controller.ts`, `users.controller.ts` — implement every game/log/invite/me route in `src/api/routes.ts` using `ZodValidationPipe` and `ApiException`:
    - `GET /games/:gameId/log` supports both `Accept: text/event-stream` (buffered subscribe-before-replay from `Last-Event-ID + 1` or `?from`, then live with heartbeat) and `Accept: application/json` (full `Game`).
    - `POST /games/:gameId/log/action` returns `204` + `Log-Offset` header.
- Added `src/server/games/games.service.test.ts` (3 tests verifying invite actor binding, decoupled `inviteAccepted` startup, and soft cancel).

All checks pass: `npx tsc --noEmit`, `tsc -p tsconfig.server.json --noEmit`, `npm run lint`, `npm run build`, `npm run server:build`, and all 85 tests (`health.test.ts` run outside sandbox for loopback binding).

---

## 3. End-to-end tests: full game via API

Goal: prove a complete multiplayer game runs correctly through the real NestJS HTTP + SSE stack (`@nestjs/testing` + `supertest`).

- Create `src/server/game.e2e.test.ts` (excluded from Vite build; run by Vitest):
  1. **Setup & invite flow**: User A creates a game → `status === "waiting"`, gets `inviteCode` and empty log; `GET /invites/:code` previews publicly including the specific `actor` seat; User B accepts → assigned to `invite.actor`, `inviteCode` cleared, `inviteAccepted` handler writes `setup` entries, `status === "active"`, `board.phase === "playing"`, `board.actorTurn === "1"`.
  2. **SSE & JSON log reads**: Open SSE on `GET /games/:id/log`, verify entries arrive in gap-free offset order with `id: <offset>`; disconnect and reconnect with `Last-Event-ID` and confirm only newer entries replay; confirm `Accept: application/json` returns full `Game` whose `fold(EMPTY_BOARD, game.log)` deep-equals `game.board`.
  3. **Concurrency & validation**:
     - Wrong `If-Match` → `409 stale_log`, log unchanged.
     - Wrong actor's turn / illegal move / extra JSON key → `422 illegal_action` or `400 invalid_request`, log unchanged.
     - Non-participant → `403 forbidden`.
     - Concurrent `POST /games/:id/log/action` with same `If-Match` → exactly one `204`, the other `409 stale_log`.
  4. **Play to completion**:
     - Drive a game through moves, `endTurn`, mana refill/exhaustion, and a win (`regicide`, `crown`, or `resign`) — confirm `204` + `Log-Offset`, live SSE delivery to both players, `status === "finished"`, `board.phase === "ended"`, `board.winner` set, further actions rejected.
  5. **Timeout**: Create a game with short `turnMs` (or controllable fake clock) and verify `GAME_ACTOR` writes `timeout` for both `onTimeout: "endTurn"` and `onTimeout: "forfeit"`.
  6. **Game lifecycle guards**: `deleteGame` soft-deletes a `waiting` game by creator (`status === "cancelled"`, invite invalidated) and fails after start or by non-creator; accepting an already-used or cancelled invite returns `409 invite_unavailable`.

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
