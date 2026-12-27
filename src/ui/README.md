# Hexality UI - Svelte Implementation

## Status: Foundation Complete (Phase 1-2)

This directory contains the new Svelte-based UI for Hexality, designed to be simpler and cleaner than the previous imperative DOM approach.

### Directory Structure

```txt
src/ui/
├── App.svelte              # Root app component with layout
├── components/
│   ├── Board.svelte        # Hex grid + pieces rendering
│   ├── ManaBar.svelte      # Player mana display
│   ├── ActionLog.svelte    # Game action log
│   ├── Timer.svelte        # Turn timer
│   ├── GameOver.svelte     # Victory modal
│   └── HexOverlay.svelte   # (placeholder) Legal actions overlay
├── stores/
│   ├── game.ts             # Game state store
│   ├── api.ts              # API connection store
│   └── ui.ts               # UI state store
├── rendering/
│   ├── board.ts            # Hex coordinate utilities
│   └── animations.ts       # (placeholder) Animation helpers
├── input/
│   ├── clicks.ts           # Click-to-hex mapping
│   └── keyboard.ts         # Keyboard shortcuts
├── api/
│   ├── client.ts           # HTTP client + SSE reader
│   └── contracts.ts        # (todo) Import API types
├── types/
│   └── ui.ts               # UI-only types
├── main.ts                 # Entry point
└── Test.svelte             # (debug) Minimal test component
```

### Completed Components

1. **Stores** (Phase 2 ✅)
   - `game.ts`: Writable store for board, log, meta, timer
   - `api.ts`: SSE connection and action posting
   - `ui.ts`: UI state (selection, hover, overlays)

2. **Components** (Phase 3 ✅)
   - `ManaBar.svelte`: Player mana + exhaustion display
   - `Timer.svelte`: Turn clock with urgency styling
   - `ActionLog.svelte`: Scrollable action history
   - `Board.svelte`: SVG hex grid with pieces
   - `GameOver.svelte`: Victory overlay modal

3. **Rendering** (Phase 4 partial ✅)
   - `board.ts`: Pointy-top hex coordinate math
   - Hex position calculation, pixel-to-hex conversion
   - Vertex generation for SVG polygon rendering

4. **Input** (Phase 5 ✅)
   - `clicks.ts`: Click/touch event handlers with hex mapping
   - `keyboard.ts`: Keyboard shortcuts (Space, Tab, Escape)

5. **API** (Phase 2 ✅)
   - `client.ts`: Fetch wrapper for game API
   - EventSource SSE for log streaming
   - Action posting with optimistic concurrency

### Technology Stack

- **Framework**: Svelte 4.2.0
- **Build**: Vite 4.5.0 (downgraded from 5/6 for stability)
- **Build Plugin**: vite-plugin-svelte 2.4.0
- **Store**: Svelte built-in stores (writable, derived, readable)
- **Rendering**: SVG (Konva optional for future perf optimization)
- **API Client**: Fetch + EventSource (native browser)
- **Config**: svelte.config.js for preprocessor setup

### Implementation Status

#### Completed ✅

1. **API Integration (Phase 7)**
   - SSE stream parsing: `LogEntry` validated and applied to store
   - Board ops applied atomically: pieces, hexes, actors, turn, phase
   - Game state sync: mana, turn, winner extracted from board
   - Game initialization: load summary, subscribe to stream
   - App lifecycle: loading/error states, query param support

#### In Progress / Next (Phase 8+)

1. **Board rendering** - integrate actual `$game.board.pieces` with Board component
2. **Legal action calculation** - use engine `getLegalActions()` for targeting
3. **Animation system** - piece movement, attacks, deaths on board ops
4. **Action submission** - clicks → `ClientAction` → POST → SSE
5. **Turn timer** - countdown logic + urgency states
6. **Keyboard shortcuts** - Space (end turn), Tab (cycle), Escape (cancel)

### How to Continue

#### Development

```bash
npm run dev        # Start Vite dev server at localhost:5173
npm run build:check # Type-check without building
```

#### Building

Once vite + vite-plugin-svelte versions are stable:

```bash
npm run build      # Compile to dist/
npm run preview    # Serve dist/ locally
```

#### Testing Components

1. Dev server HMR will hot-reload Svelte components
2. Browser DevTools can inspect component state
3. Svelte DevTools browser extension helpful for debugging stores

### Integration Points

#### With Engine (`@engine`)

- `Board` component should display `$game.board.pieces`
- `ManaBar` reads `$game.mana`, `$game.maxMana`
- Legal action calculation uses `getLegalActions()` from engine
- Action submission creates `ClientAction` objects from engine types

#### With API (`@api`)

- `api` store connects to `GET /games/{id}/log` (SSE)
- Posts `ClientAction` to `POST /games/{id}/log/action`
- `GameSummary` type describes initial game state
- `LogEntry` type describes action log entries

### File Dependencies

**Data Flow**:

```
API (SSE)
  ↓
stores/api.ts (subscribe to events)
  ↓
stores/game.ts (update board state)
  ↓
components/* (subscribe to game store)
  ↓
renders Board, ManaBar, Timer, ActionLog, GameOver
```

**Input Flow**:

```
User clicks/taps hex
  ↓
input/clicks.ts (convert pixel → hex)
  ↓
App.svelte handleHexClick()
  ↓
Calculate action via engine getLegalActions()
  ↓
stores/api.ts postAction()
  ↓
POST to /games/{id}/log/action
  ↓
API validates + writes log
  ↓
SSE broadcasts back to all clients
  ↓
stores/game.ts updates
  ↓
Components re-render (reactive)
```

### Performance Considerations

- **SVG rendering**: Fine for 61-hex board; switch to Konva canvas if needed for 1000+ hexes
- **State subscriptions**: Svelte automatically unsubscribes on component destroy
- **Animations**: Frame-based via requestAnimationFrame in `rendering/animations.ts` (TODO)

### Testing Strategy

1. **Unit tests** for utility functions:
   - `rendering/board.ts` hex math
   - `input/clicks.ts` coordinate conversion

2. **Component testing** (Svelte Testing Library):
   - ManaBar display accuracy
   - Timer countdown
   - Action log entry rendering

3. **Integration tests**:
   - Full game flow: load → click piece → action → board updates
   - API connection: SSE stream receives updates
   - Turn transitions: mana refresh, exhaustion reset

### Future Enhancements

- Animations for piece movement, attacks
- Sound effects integration
- Mobile touch optimization
- Accessibility (keyboard nav, ARIA labels)
- Dark/light theme toggle
- Replay viewer with timeline scrubbing
