# Hexality: Full Game Playability via API

**Status**: Planning complete  
**Target**: 2-3 weeks to MVP (fully playable)  
**Last Updated**: 2026-12-27

---

## Executive Summary

The game engine and API are complete with 95+ passing tests. The React UI is scaffolded with Zustand stores and components. To make the game fully playable, we need to:

1. **Render the board** with hexes, pieces, and terrain (Phase 1)
2. **Handle player input** to select pieces and execute actions (Phase 2)
3. **Wire up game initialization & flow** (lobby → game → victory) (Phase 3)
4. **Polish UI/UX** for a polished experience (Phase 4)

This plan prioritizes the **MVP** (Phases 1-3) as the critical path, with Phase 4 as optional polish.

---

## Current State

### ✅ What's Complete

**Engine** (`src/engine/`)

- Pure game rules: pieces, actions, board state
- 95+ tests passing
- Exports: `GameState`, `Board`, `Action`, `getLegalActions()`, `applyAction()`

**API** (`src/api/`)

- NestJS application with game lifecycle
- Endpoints:
  - `GET /games/{id}` — fetch game summary + current board
  - `GET /games/{id}/log` — SSE stream of log entries
  - `POST /games/{id}/log/action` — cast action with optimistic locking (If-Match)
  - `POST /games` — create game
  - Invite system for multi-player join
- Full E2E tests covering game flow

**UI Foundation** (`src/ui/`)

- React 19 + Zustand stores
- **gameStore** — board, log, mana, turn, winner
- **apiStore** — SSE connection, action posting
- **uiStore** — selection, hover, modals
- **API client** (`client.ts`) — Fetch + EventSource
- **Stubs**: Board, ManaBar, Timer, ActionLog, GameOver components
- **Styles**: App.css + component CSS

### ❌ What's Missing

1. **Board Rendering** — Board component is placeholder, no hexes/pieces displayed
2. **Input Handling** — No click-to-action pipeline
3. **Game Initialization** — No lobby, no way to join/create from UI
4. **Legal Action UI** — No visual feedback on legal moves/targets
5. **Game Flow** — No state machine (lobby → loading → active → gameover)

---

## Phase 1: Core Board Rendering (MVP Foundation)

**Duration**: 4–6 hours  
**Goal**: Players see the board state update in real-time

### 1.1 Rendering Engine

**Files to create**:

- `src/ui/rendering/hexagon.ts` — SVG hex drawing utilities
- `src/ui/rendering/pieces.ts` — Piece asset/visual definitions  
- `src/ui/rendering/renderer.ts` — Main board render orchestration

**Responsibilities**:

- Convert `Board` state to SVG elements
- Pointy-top hexagon layout (using existing `src/ui/rendering/board.ts` hex math)
- Render terrain hexes (empty, stone, crown, pickup)
- Render pieces with owner color + type
- Support selection & hover highlighting
- Responsive scaling

**Key Functions**:

```typescript
// hexagon.ts
export function hexToPixel(q: number, r: number, size: number, layout: HexLayout): [number, number]

// pieces.ts
export interface PieceVisual {
  type: PieceType;
  owner: 0 | 1;
  health?: number;
}
export function renderPiece(piece: Piece, pos: [number, number]): SVGElement

// renderer.ts
export function renderBoard(board: Board, size: number, selected?: string): SVGElement
```

### 1.2 Update Board Component

**File**: `src/ui/components/Board.tsx`

**Current**:

```typescript
// Placeholder with text
<svg>Board (not yet rendered)</svg>
```

**Changes**:

- Import rendering engine from 1.1
- Subscribe to `useGameStore()` for `board` and `log`
- Call `renderBoard(board, viewportSize)` on each update
- Mount SVG into DOM
- Add `className` for CSS styling
- Stubbed click/hover handlers (ready for Phase 2)

**Integration Points**:

```typescript
const board = useGameStore((state) => state.board);
const svg = renderBoard(board, 600);
// Mount svg to DOM
```

### 1.3 Game Initialization Hook

**File**: `src/ui/hooks/useGameInit.ts`

**Responsibilities**:

- Load game ID from URL query params (`?gameId=...`)
- Call `initializeGame(gameId)` from apiStore
- Wait for first SSE event (board arrives)
- Handle errors (404, network, etc.)
- Cleanup SSE connection on unmount

**Returns**:

```typescript
interface GameInitState {
  loading: boolean;
  error: Error | null;
  gameId: string | null;
}
```

**Usage in App.tsx**:

```typescript
const { loading, error, gameId } = useGameInit();
if (loading) return <div>Loading game...</div>;
if (error) return <div>Error: {error.message}</div>;
return <Board />;
```

### 1.4 Deliverable

✅ Players see:

- Board with all 61 hexes rendered
- Terrain visualization (stones, crown, pickups)
- Pieces in correct positions with owner colors
- Real-time updates when server broadcasts log entries

---

## Phase 2: Player Interaction & Action System

**Duration**: 4–6 hours  
**Goal**: Players can click pieces and execute actions

### 2.1 Action Selection Store

**File**: `src/ui/stores/actionStore.ts`

**State**:

```typescript
interface ActionState {
  selectedPieceId: string | null;
  selectedAction: AimedId | null;  // walk, melee, shoot, etc.
  legalMoves: Hex[] | null;        // destinations for walk
  validTargets: Hex[] | null;      // targets for selected action
}
```

**Actions**:

- `selectPiece(pieceId)` — set selected piece, compute legal moves
- `selectAction(actionId)` — set action, recompute targets
- `selectTarget(hex)` — confirm target, submit action
- `clear()` — reset selection

**Integration**:

- Use engine `getLegalActions()` to compute legal moves
- Use engine `targetsOf()` to compute valid targets for action
- Clear on SSE event (after action completes)

### 2.2 Input Handler Hook

**File**: `src/ui/hooks/useInputHandler.ts`

**Responsibilities**:

- Listen to Board click events
- Convert pixel coords → hex coords (using `src/ui/rendering/board.ts`)
- Dispatch to actionStore:
  - Click empty hex → clear selection
  - Click piece → select piece
  - Click with action selected → submit action
- Provide visual feedback on each step

**Returns**:

```typescript
interface InputHandlers {
  onHexClick(hex: Hex): void;
  onHexHover(hex: Hex | null): void;
  selectedPiece: string | null;
  validMoves: Hex[];
  validTargets: Hex[];
}
```

### 2.3 Board Component Enhancements

**File**: `src/ui/components/Board.tsx` (extend from Phase 1)

**Changes**:

- Add `onClick` and `onMouseMove` handlers to SVG
- Render visual overlays:
  - **Selected piece**: bright border or glow
  - **Legal moves**: subtle highlight on hexes
  - **Valid targets**: red/orange highlight on target hexes
  - **Hover**: slight opacity change
- Show action menu (walk, melee, shoot, etc.) near selected piece
- Provide keyboard shortcuts:
  - `1-9` to select action
  - `Escape` to deselect
  - `Space` to end turn

**Code example**:

```typescript
function Board() {
  const board = useGameStore((state) => state.board);
  const { onHexClick, selectedPiece, validMoves } = useInputHandler();
  
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const hex = pixelToHex(e.clientX, e.clientY);
    onHexClick(hex);
  };

  return (
    <svg onClick={handleSvgClick}>
      {/* Board hexes */}
      {renderBoard(board, 600)}
      {/* Overlay: selected piece */}
      {selectedPiece && renderSelection(selectedPiece)}
      {/* Overlay: legal moves */}
      {validMoves.map(hex => renderHighlight(hex, 'move'))}
    </svg>
  );
}
```

### 2.4 Deliverable

✅ Players can:

- Click a piece to select it
- See legal moves highlighted
- Click action to select it
- See valid targets highlighted
- Click target to execute action
- Receive confirmation (action submitted) or error (illegal move)

---

## Phase 3: Game Flow & Initialization

**Duration**: 3–4 hours  
**Goal**: Complete game lifecycle (lobby → game → victory)

### 3.1 Game Lobby Component

**File**: `src/ui/components/GameLobby.tsx`

**Features**:

- **Create Game**: button + form for game config
  - Calls `POST /games`
  - Shows invite code (copy to clipboard)
  - Shows waiting room for opponents
- **Join Game**: input field for invite code
  - Calls `GET /invites/{code}` to preview
  - Calls `POST /invites/{code}/accept` to join
  - Navigates to game once accepted

**State**:

```typescript
interface LobbyState {
  mode: 'choose' | 'create' | 'join';
  gameId?: string;
  inviteCode?: string;
  error?: string;
  loading: boolean;
}
```

**Integration**:

- Use apiStore methods: `createGame()`, `acceptInvite(code)`
- Navigate to `/game?gameId=...` on success

### 3.2 Game Router & Navigation

**File**: `src/ui/App.tsx` (refactor)

**States**:

- **Lobby**: Not in a game, choose create/join
- **Loading**: Connecting to game
- **InGame**: Active gameplay
- **GameOver**: Show result, offer "New Game"

**Code structure**:

```typescript
export function App() {
  const { gameId } = useGameInit();
  const winner = useGameStore((state) => state.winner);

  if (!gameId) {
    return <GameLobby />;  // State: Lobby
  }

  if (winner !== null) {
    return <GameOverScreen />;  // State: GameOver
  }

  return <GameBoard />;  // State: InGame
}
```

**Navigation**:

- Lobby → InGame: `gameId` set (URL param)
- InGame → GameOver: `winner` detected (store update)
- GameOver → Lobby: "New Game" clears `gameId` (navigate to `/`)

### 3.3 Game Initialization Hook

**File**: `src/ui/hooks/useGameInit.ts` (expand from Phase 1)

**Responsibilities**:

- Extract `gameId` from URL query params
- Connect to API via `apiStore.connect(gameId)`
- Wait for first board state (SSE event)
- Retry on network error (exponential backoff)
- Cleanup on unmount (call `apiStore.disconnect()`)

**Returns**:

```typescript
interface UseGameInitReturn {
  gameId: string | null;
  loading: boolean;
  error: Error | null;
}
```

**Error cases**:

- **404**: Game not found → show "Game not found, return to lobby"
- **Network**: Can't connect → show "Connection failed, retrying..."
- **Stale**: Log offset mismatch → reload full game state

### 3.4 Deliverable

✅ Complete flow:

1. Player goes to `/` → sees Lobby
2. Click "Create Game" → game created, invite code shown
3. Second player uses invite code → joins game
4. Both players see board, can take turns
5. Game ends (win condition met) → shows "Player 1 wins!"
6. Click "New Game" → back to Lobby

---

## Phase 4: Polish & UX (Optional for MVP)

**Duration**: 2–3 hours  
**Goal**: Professional, debuggable UI

### 4.1 Action Log Improvements

**File**: `src/ui/components/ActionLog.tsx` (enhance)

**Changes**:

- Pretty-print log entries: `"Player 1 walked to E5"` instead of JSON
- Color-code by actor (Player 0 = blue, Player 1 = red)
- Show action outcomes: damage dealt, mana spent, etc.
- Animate new entries sliding in
- Show actor names (from `gameStore.actors`)

**Helper function**:

```typescript
function describeLogEntry(entry: LogEntry, actors: ActorUsers): string {
  const actor = actors[entry.actorId];
  switch (entry.action.id) {
    case 'walk':
      return `${actor.name} walked to ${hexToString(entry.action.to)}`;
    case 'melee':
      return `${actor.name} attacked ${entry.targetId}`;
    // ...
  }
}
```

### 4.2 Player Info Display

**File**: `src/ui/components/PlayerInfo.tsx` (new)

**Shows**:

- Current player name + indicator
- Mana: `3/5` (current/max)
- Pieces on board (count + health)
- Turn number
- Time until timeout (from `board.turnDeadline`)

**Position**: Top-left (Player 1) and bottom-left (Player 0)

### 4.3 Status Bar

**File**: `src/ui/components/StatusBar.tsx` (new)

**Shows**:

- Connection status: 🟢 Connected / 🟡 Reconnecting / 🔴 Disconnected
- Current phase: "Waiting for opponent" / "Your turn" / "Opponent's turn"
- Last error (if any): "Invalid move: not enough mana"
- Action feedback: "✓ Action submitted" (brief animation)

**Position**: Bottom of screen or as toast notifications

### 4.4 Deliverable

✅ Players see:

- Clear action descriptions in log
- Current player & mana info
- Connection status
- Real-time error messages

---

## Critical Implementation Details

### Board State Sync Flow

```
1. Player opens game URL with ?gameId=xyz
   ↓
2. useGameInit() calls apiStore.connect(gameId)
   ↓
3. apiStore fetches /games/{gameId} → gets GameSummary + Board
   ↓
4. apiStore connects to /games/{gameId}/log via EventSource (SSE)
   ↓
5. gameStore receives each LogEntry via SSE
   ↓
6. LogEntry.diff (BoardOp[]) applied to Board state
   ↓
7. Board component re-renders via useGameStore subscription
   ↓
8. Player sees board update in real-time
```

### Action Submission Flow

```
1. Player clicks piece → actionStore.selectPiece(id)
   ├─ Compute legal moves via engine.getLegalActions()
   └─ Board highlights legal moves
   
2. Player clicks action → actionStore.selectAction(actionId)
   ├─ Compute valid targets via engine.targetsOf(piece, action)
   └─ Board highlights valid targets
   
3. Player clicks target hex → actionStore.selectTarget(hex)
   ├─ Construct ClientAction: { id, from, to, to2?, ... }
   ├─ Call apiStore.postAction(action, currentOffset)
   └─ Show "Submitting..." state
   
4. POST /games/{gameId}/log/action with If-Match header
   ├─ Server validates action
   ├─ Server writes LogEntry
   └─ Server responds with new offset
   
5. SSE broadcasts LogEntry to all clients
   ├─ gameStore receives via apiStore subscriber
   ├─ Board state updated
   ├─ actionStore cleared
   └─ Board re-renders
   
6. If stale (409 Conflict):
   ├─ Another player acted first
   ├─ Show "Move was blocked, try again"
   └─ Reload board state
```

### Error Handling

| Error | Root Cause | UI Response |
| ------- | ----------- | ------------- |
| 404 | Game not found | "Game not found. Return to lobby." |
| 409 | Stale offset (another player acted first) | "Your move was blocked. The board changed. Try again." |
| 422 | Illegal action (out of range, no mana, etc.) | Show specific reason: "Not enough mana" / "Out of range" |
| Network timeout | No connection | "Connection lost. Reconnecting..." + retry |
| Phase error | Game already over | "Game is over. Create a new game." |

### Type Safety

All communication is validated with Zod:

- `GameSummary` from API
- `LogEntry` from SSE
- `ClientAction` to API
- Store slices exported as TypeScript types

---

## Testing Strategy

### Unit Tests (Existing Infrastructure)

Keep all 95+ engine tests as-is. Add tests for new code:

```bash
# Component tests
npx vitest src/ui/components/Board.test.tsx
npx vitest src/ui/components/GameLobby.test.tsx

# Hook tests
npx vitest src/ui/hooks/useInputHandler.test.ts
npx vitest src/ui/hooks/useGameInit.test.ts

# Store tests
npx vitest src/ui/stores/actionStore.test.ts
```

### Integration Tests (Extend Existing)

Extend `src/api/game.e2e.test.ts` with UI scenarios:

```typescript
describe('Full game flow', () => {
  it('Two players can play a complete game', async () => {
    // Create game via API
    // Both players connect via API + SSE
    // Player 1 submits action
    // Player 2 sees update
    // Game ends
  });
});
```

### Manual Testing Checklist

**Phase 1**:

- [ ] Board renders with all hexes
- [ ] Pieces appear in correct positions
- [ ] Server sends SSE event → board updates live
- [ ] Responsive: works at different viewport sizes

**Phase 2**:

- [ ] Click piece → legal moves highlight
- [ ] Click action → valid targets highlight
- [ ] Click target → action submits
- [ ] Error: click invalid target → shows error message
- [ ] Error: stale offset (409) → board reloads

**Phase 3**:

- [ ] Create game → invite code shown
- [ ] Join game via invite code → board loads
- [ ] Turn timer counts down
- [ ] Opponent's turn → current player disabled
- [ ] Game ends → shows winner
- [ ] New Game → back to lobby

**Phase 4**:

- [ ] Action log entries readable
- [ ] Mana bar updates correctly
- [ ] Status bar shows connection + phase
- [ ] Errors display clearly

---

## Priority Order for Implementation

### Week 1: Rendering & Initialization

- [ ] Phase 1.1: Rendering engine (hexagon, pieces, renderer)
- [ ] Phase 1.2: Update Board component
- [ ] Phase 1.3: Game initialization hook
- **Checkpoint**: Board displays with real-time SSE sync

### Week 2: Input & Actions

- [ ] Phase 2.1: Action selection store
- [ ] Phase 2.2: Input handler hook
- [ ] Phase 2.3: Board component enhancements
- **Checkpoint**: Players can click and submit actions

### Week 3: Game Flow

- [ ] Phase 3.1: Game Lobby component
- [ ] Phase 3.2: Game router & navigation
- [ ] Phase 3.3: Game initialization hook (expand)
- **Checkpoint**: Complete lobby → game → victory flow

### Week 4: Polish & Testing (Optional)

- [ ] Phase 4.1–4.3: UI polish
- [ ] E2E tests for full flow
- [ ] Manual testing & bug fixes

---

## Architecture Principles

### 1. Separation of Concerns

- **Engine**: Pure, no DOM, no IO
- **API**: Stateless, computes from Board
- **UI**: Reactive (Zustand + React), no game logic

### 2. Type Safety

- Zod validates all API boundaries
- Stores export types for components
- Engine types used directly (no adapters)

### 3. Performance

- Memoize Board rendering if >100 pieces
- Batch SSE events if >10 per second
- Lazy-load components (Phase 4+)

### 4. Testability

- Hooks can be tested in isolation (mock stores)
- Components can be tested with mock data
- E2E tests cover complete flows

---

## Files to Create/Modify

### New Files

```
src/ui/rendering/
├── hexagon.ts              (new)
├── pieces.ts               (new)
└── renderer.ts             (new)

src/ui/components/
├── Board.tsx               (enhance)
├── GameLobby.tsx           (new)
├── GameOverScreen.tsx      (new)
├── PlayerInfo.tsx          (new)
└── StatusBar.tsx           (new)

src/ui/hooks/
├── useGameInit.ts          (new)
├── useInputHandler.ts      (new)
└── useActionSelection.ts   (new)

src/ui/stores/
└── actionStore.ts          (new)

src/ui/input/
└── clicks.ts               (adapt existing)
```

### Modified Files

```
src/ui/App.tsx             (add router logic)
src/ui/components/Board.tsx (Phase 1 + 2)
src/ui/stores/gameStore.ts (add lifecycle tracking if needed)
src/ui/stores/apiStore.ts  (expand with createGame, acceptInvite)
```

---

## Success Criteria

### MVP (Phases 1–3)

- ✅ Players can create and join games from URL
- ✅ Board displays with real-time SSE sync
- ✅ Players can click pieces and submit actions
- ✅ Actions are validated on server
- ✅ Game flow from lobby → victory → new game
- ✅ All 95 existing tests still pass

### Nice-to-Have (Phase 4)

- ✅ Animations for piece movement
- ✅ Sound effects
- ✅ Polished error messages
- ✅ Connection status indicator

---

## Known Blockers & Mitigations

| Blocker | Impact | Mitigation |
| --------- | -------- | ----------- |
| Board rendering complexity | Timeline risk | Start simple (SVG circles), iterate |
| Stale action handling | Player confusion | Show clear error + offer reload |
| Performance with animation | Frame drops | Profile first, optimize if needed |
| Mobile touch support | UX on phones | Use pointer events, test on device |

---

## Next Steps

1. **Review this plan** with team/stakeholders
2. **Start Phase 1.1** (Rendering engine)
3. **Set up development environment**:

   ```bash
   npm run dev        # UI dev server on :5173
   npm run api:dev    # API server on :3000
   ```

4. **Test full flow** with two browser windows
5. **Iterate on feedback** (animations, polish, etc.)

---

## References

- **Engine docs**: `docs/GAMEDESIGN.md` (rules), `docs/SAD.md` (architecture)
- **API docs**: `src/api/dto/routes.ts` (endpoints), `src/api/games/games.service.ts` (business logic)
- **Existing tests**: `src/api/game.e2e.test.ts` (integration reference)
- **Hex math**: `src/ui/rendering/board.ts` (coordinate conversion)
