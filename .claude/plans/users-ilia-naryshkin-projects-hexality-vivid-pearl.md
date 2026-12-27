# Hexality: New UI with Svelte + Konva/SVG

## Context

The current UI (`src/web/`) is imperative vanilla TypeScript with direct DOM/SVG manipulation. While functional, it's tightly coupled to rendering logic and hard to extend. The new architecture separates:
- **Game engine** (`src/engine/`): Pure game logic (append-only log, board state, action validation)
- **API server** (`src/api/`): NestJS backend with game state management and HTTP contracts
- **New UI** (`src/ui/`): Svelte-based client that connects to the API, with Konva (canvas) or SVG for rendering

The new UI should be:
1. **Simpler**: Clear separation of concerns (components, state, rendering)
2. **Cleaner**: Component-based architecture, less imperative DOM manipulation
3. **Connected**: Read from NestJS API via REST/SSE, write via POST actions
4. **Maintainable**: TypeScript, type-safe, easier to extend with new actions/pieces

## Architecture

### High-Level Flow
```
Svelte Components (UI state, layout)
  ↓
Game Store (Svelte store: board, log, players, turn, timer)
  ↓
Konva/SVG Canvas (rendering board, pieces, overlays)
  + Input handling (click/tap → hex, action → server)
  ↓
NestJS API (validation, writing log)
  ↓
Engine (processing, state transitions)
```

### Directory Structure
```
src/ui/
├── App.svelte              # Root app, layout (mana bars, board, log, timer)
├── components/
│   ├── Board.svelte        # Hex grid + pieces (Konva or SVG)
│   ├── ManaBar.svelte      # Player mana + exhaustion indicator
│   ├── ActionLog.svelte    # Scrollable action log
│   ├── Timer.svelte        # Turn clock + info
│   ├── GameOver.svelte     # Victory overlay
│   └── HexOverlay.svelte   # Legal actions, hover highlights, range indicators
├── stores/
│   ├── game.ts             # Readable/writable: board, log, meta, turn state
│   ├── api.ts              # SSE stream reader, action poster
│   └── ui.ts               # UI state: selected piece, hover hex, overlays
├── rendering/              # Canvas/SVG rendering logic
│   ├── board.ts            # Hex grid layout (use engine/hex.ts)
│   ├── konva.ts            # Konva layer setup and shapes (or switch to SVG)
│   └── animations.ts       # Frame-based animation helpers
├── input/
│   ├── clicks.ts           # Map SVG/canvas clicks → hex coords
│   └── keyboard.ts         # Keyboard shortcuts (Space→end turn, Tab→cycle piece)
├── api/
│   ├── client.ts           # SSE reader + action poster (fetch wrapper)
│   └── contracts.ts        # Import @api DTO types
├── types/                  # UI-only types
│   └── ui.ts               # SelectionState, HoverState, etc.
└── main.ts                 # Entry point
```

### Technology Stack
- **Framework**: Svelte 4+
- **Build**: Vite (already configured)
- **Rendering**: Konva (canvas) or SVG (keep existing, clean up)
- **Store**: Svelte stores (writable, derived)
- **API Client**: Fetch API + EventSource (SSE)
- **Contracts**: Import from `@api` (Zod schemas)
- **Styling**: Scoped CSS in .svelte files (or global for themes)

## Key Files to Modify/Create

### New Files (src/ui/)
1. **App.svelte** — Root layout: 3-column grid (log, board, timer) + mana bars top/bottom
2. **components/Board.svelte** — Main game board; handles rendering + input delegation
3. **components/HexOverlay.svelte** — Legal targets, hover, range previews
4. **components/ManaBar.svelte** — Mana pool display + exhaustion indicators (per player)
5. **components/ActionLog.svelte** — Scrollable log of actions
6. **components/Timer.svelte** — Turn clock + current player + turn count
7. **components/GameOver.svelte** — Victory modal overlay
8. **stores/game.ts** — Svelte store: board, meta, log, processed offset
9. **stores/api.ts** — API communication: SSE reader, action POST
10. **stores/ui.ts** — UI state: selected piece, hover hex, overlay state
11. **rendering/board.ts** — Pure hex grid layout (call engine/hex functions)
12. **rendering/konva.ts** (or svg.ts) — Canvas/SVG layer setup
13. **input/clicks.ts** — SVG/canvas click → hex ID converter
14. **api/client.ts** — Fetch wrapper for API calls
15. **types/ui.ts** — UI-only types
16. **main.ts** — Entry point

### Modified Files
1. **package.json**
   - Add devDeps: `svelte@^4.0.0`, `svelte-preprocess@^5.0.0`
   - Add deps: `konva@^9.0.0` (if using Konva) or keep SVG
   - Remove old UI dependencies if any
   - Update build script: `npm run build` still works (Vite handles both engine + UI)

2. **vite.config.ts**
   - Add Svelte plugin: `import { svelte } from 'vite-plugin-svelte'`
   - Entry: `src/ui/main.ts` (or update `index.html` to point to it)

3. **index.html**
   - Update `<script>` to point to `src/ui/main.ts` instead of `src/web/app.ts`
   - Keep existing style (or move to Svelte global CSS)
   - Update meta tags if needed

4. **tsconfig.json**
   - Add `"svelte"` to `compilerOptions.types` if not auto-detected
   - Ensure `moduleResolution` supports path aliases (`@engine`, `@api`)

5. **.gitignore**
   - Add Svelte build artifacts if any (usually handled by Vite)

### Deprecated (src/web/)
- Mark as deprecated; keep for reference or run tests against old UI
- Do not delete; can archive or move to `src/web-deprecated/`

## Implementation Plan

### Phase 1: Setup & Foundations (1–2 hours)
1. Install Svelte + Vite plugin; update package.json & build config
2. Create src/ui/ directory structure
3. Scaffold main.ts, App.svelte, main entry point
4. Verify Svelte builds and runs

### Phase 2: Stores & API (2–3 hours)
1. **stores/game.ts** — Svelte writable store with board, meta, log, processed offset
2. **stores/api.ts** — EventSource SSE reader, action poster (fetch)
3. **stores/ui.ts** — Selected piece, hover hex, UI overlays
4. Test SSE connection to running API server

### Phase 3: Components (3–4 hours)
1. **ManaBar.svelte** — Display player mana + exhaustion (top & bottom)
2. **Timer.svelte** — Clock, turn count, current player
3. **ActionLog.svelte** — Scrollable log, one line per action
4. **Board.svelte** — Main board component; delegates to rendering layer
5. **HexOverlay.svelte** — Legal targets, hover, range overlays
6. **GameOver.svelte** — Victory modal

### Phase 4: Rendering (3–4 hours)
1. **rendering/board.ts** — Use engine/hex functions to calculate hex positions
2. **rendering/konva.ts** (or svg.ts) — Layer setup, piece/stone/hex shapes
3. **rendering/animations.ts** — Frame interpolation helpers
4. Test rendering with mock board state

### Phase 5: Input (1–2 hours)
1. **input/clicks.ts** — Click → hex ID mapping (use SVG getBoundingClientRect or canvas coordinate math)
2. **input/keyboard.ts** — Keyboard shortcuts (Space→end turn, Tab→cycle)
3. Wire into Board component

### Phase 6: Integration (1–2 hours)
1. Connect stores to components
2. Test full flow: click piece → POST action → SSE update → board re-render
3. Test mana, exhaustion, timer, log updates

### Phase 7: Polish & Config (1–2 hours)
1. Update package.json scripts (dev, build, test)
2. Update vite.config.ts for Svelte plugin
3. Update index.html entry point
4. Verify quality gates: tsc, lint, test
5. Clean up deprecated files or move to archive

## Verification

### During Development
- **Build**: `npm run build` completes without errors
- **Dev**: `npm run dev` runs Vite + Svelte HMR
- **Type check**: `npx tsc --noEmit` passes
- **Lint**: `npm run lint` passes (ESLint + Prettier)

### End-to-End Tests
1. **Local play**: Start dev server + API server
2. **Click flow**: Select piece → click target → see mana deduct, action log update
3. **Turn transitions**: Confirm mana resets, exhaustion clears
4. **Timer**: Confirm clock counts down, turn ends
5. **Network**: Verify SSE stream receives updates, POST actions succeed
6. **Mana bar**: Confirm display matches state (current/max, exhaustion indicators)
7. **Action log**: Confirm readable, one line per action, scrolls

### Quality Gates
- `npx tsc --noEmit` ✓
- `npm run lint` ✓
- `npm test -- --run` ✓ (all tests pass)

## Notes & Gotchas

1. **SVG vs. Konva**: Current code uses SVG with `<svg>` elements. Konva uses HTML5 canvas. Both work; Konva may be faster for large boards but SVG is simpler to reason about. Plan allows either; choose based on performance needs.
2. **Contracts**: Import Zod schemas from `@api` (e.g., `ClientAction`, `GameSummary`). Keep UI types separate in `src/ui/types/`.
3. **State sync**: Store subscribes to SSE stream and updates board; components subscribe to store. Reactive by design.
4. **Keyboard**: Use `.addEventListener('keydown', ...)` for global shortcuts; scope to board context when possible.
5. **Testing**: Vitest can test Svelte components with `@testing-library/svelte`. Add if needed post-MVP.
6. **Mobile**: Keep responsive; test on tablet and mobile viewports (Svelte makes this easy with media queries).

## Success Criteria

- ✅ UI renders at localhost:5173
- ✅ Connects to API server (SSE + POST)
- ✅ Gameplay loop works: click piece → action → board updates
- ✅ Mana, exhaustion, timer, log display correctly
- ✅ No console errors, type-safe
- ✅ All quality gates pass
- ✅ Code is cleaner and easier to extend than src/web/
