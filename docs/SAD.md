# Solution Architecture Document (SAD)

## Application Architecture

Hard split: `src/engine` is pure game rules with no DOM, `src/web` is rendering and input with no game logic, `src/ai` only uses the engine API, `src/eval` plays hardcoded scenarios with the AI as a balance gate (run by Vitest).

Everything is an **Action**: an id plus arguments (`melee`, `shoot`, `walk`, `endTurn`, `manaSpawn`, ...). Each id has one callback in `ACTIONS` (`actions.ts`) that validates, changes the board and/or meta, and returns follow-up Actions.

```
click -> write(log, action) -> step: handler(state, action) -> state' (+ follow-ups written to the log tail)
```

The log is a plain list with two operations, `write` (append) and `read(offset)`. The engine keeps a `processed` cursor and only the latest board + meta; no snapshots or per-offset history. `step` processes the entry at the cursor (invalid or stale ones are `skipped`), `drain` steps until idle, a winner is set, or `MAX_QUEUE_ACTIONS`.

The UI submits the player Action and then calls `step` once per animation tick (`framesFor`), reading the new board, the Action and its `skipped` flag to animate, play sound and add an Action Log line while input is locked.

board = { pieces: Map<"q,r", Piece>, stones, pickup }   changed only by Action handlers
meta  = { mana, maxMana, exhaustion, turn, currentPlayer, winner, pickupCooldown, pickupDrought }
log   = Action[]                                         append-only
```

- The board is data. `replay(start, log)` re-runs every log entry through the `ACTIONS` callbacks. Army setup (`pieceSpawn`, played one piece at a time before the game starts) and pickup spawns (`manaSpawn`, hex stored in the `endTurn` Action) are Actions, so replay needs no randomness.
- A stale or invalid Action is skipped: it stays in the log, the cursor advances, nothing changes.
- Meta is deliberately outside the board and the log. Pickup collection and king kills or Crown arrivals update it as a side effect of processing, so `replay` rebuilds the board but not mana or the winner (see "What's Missing" in the game design doc).

## Technology Architecture

### Stack

- **Language**: TypeScript
- **Rendering**: SVG (inline, no canvas)
- **Framework**: None — vanilla TS + DOM
- **Build**: Vite
- **Testing**: Vitest

### PWA

The game is an installable, offline-capable PWA. Files: `public/manifest.webmanifest`, the SVG and PNG icons in `public/`, `public/sw.js`, and `src/web/pwa.ts` (registers the worker in production builds only).

Caveats:

- **iOS installation is user-initiated.** iOS browsers do not show an automatic PWA install prompt; use the browser's Share menu and choose “Add to Home Screen”. The PNG `apple-touch-icon` is used for the home-screen icon.
- **Cache version.** `CACHE` in `public/sw.js` must be bumped when the precache list changes, so old caches are dropped on activate.
- **Caching strategy.** Navigations are network-first (falling back to the cached `/`); other same-origin GETs are stale-while-revalidate, so a new build can show up one reload late.
- **Absolute paths.** The manifest, worker registration and precache use root paths (`/`), matching `base: "/"` in `vite.config.ts`. Changing `base` (e.g. a subpath deploy) requires updating them.
- **No service worker in dev.** Registration is skipped outside production; test with `npm run build && npm run preview`.
