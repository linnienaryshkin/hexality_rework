# Hexality UI: Svelte → React Migration Plan

**Status**: Planning phase  
**Reason**: Svelte version compatibility issues. React has better ecosystem stability and tooling.

## Phase 1: Setup & Dependencies (Day 1)

### Remove Svelte

```bash
npm uninstall svelte svelte-preprocess @sveltejs/vite-plugin-svelte
npm uninstall vite-plugin-svelte  # old package
```

### Add React Stack

```bash
npm install react react-dom
npm install -D @vitejs/plugin-react @types/react @types/react-dom
```

### Keep stable versions

- Vite: 5.1.0 ✓
- TypeScript: 5.7.2 ✓
- Vitest: 2.1.0 ✓

### Update vite.config.ts

```typescript
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // ... rest same
});
```

---

## Phase 2: Directory Structure (Day 1-2)

```
src/ui/
├── App.tsx                       # Root component
├── main.tsx                      # Entry (replaces main.ts)
├── components/
│   ├── Board.tsx                 # Hex grid + pieces
│   ├── ManaBar.tsx               # Player mana display
│   ├── Timer.tsx                 # Turn timer
│   ├── ActionLog.tsx             # Game log
│   ├── GameOver.tsx              # Victory modal
│   └── HexOverlay.tsx            # Legal actions
├── stores/
│   ├── gameStore.ts              # Zustand or Jotai store (replaces Svelte store)
│   ├── apiStore.ts               # API + SSE (refactor)
│   └── uiStore.ts                # UI state (refactor)
├── hooks/
│   ├── useGame.ts                # Custom hook for game state
│   ├── useApi.ts                 # Custom hook for API
│   └── useGameInit.ts            # Game initialization
├── types/
│   └── ui.ts                     # (keep as-is)
├── rendering/
│   ├── board.ts                  # (keep hex math)
│   └── animations.ts             # React animation library (Framer Motion)
├── input/
│   ├── clicks.ts                 # Click handler (keep, adapt to React)
│   └── keyboard.ts               # Keyboard hooks (keep, adapt)
└── App.css                       # Styles (keep or migrate to Tailwind)
```

---

## Phase 3: State Management (Day 2-3)

### Option A: Zustand (Recommended - lightweight)

```bash
npm install zustand
```

**gameStore.ts** structure:

```typescript
import { create } from 'zustand';
import type { GameStore } from '@engine';

export const useGameStore = create<GameState>((set) => ({
  board: null,
  log: [],
  // ... fields
  setGameState: (state) => set(state),
  updateBoard: (board) => set({ board }),
  reset: () => set(initialState),
}));
```

**Usage in components**:

```typescript
function ManaBar() {
  const { mana, maxMana } = useGameStore();
  return <div>{mana} / {maxMana}</div>;
}
```

### Option B: Jotai (Alternative - atoms)

Similar lightweight model, slightly different API.

---

## Phase 4: Component Migration (Day 3-5)

### Per-component checklist

1. Convert `.svelte` → `.tsx`
2. Replace reactive stores with hooks (`useGameStore()`)
3. Replace Svelte event handlers → React `onClick`, `onChange`, etc.
4. Replace CSS scoping → CSS modules or inline styles

### Example: ManaBar.svelte → ManaBar.tsx

```typescript
// Before (Svelte)
export let player: 0 | 1;
export let current: number;
export let max: number;

$: exhaustion = getExhaustion(player);

// After (React)
interface ManaBa Props {
  player: 0 | 1;
  current: number;
  max: number;
}

export function ManaBar({ player, current, max }: ManaBarProps) {
  const exhaustion = getExhaustion(player);
  return (
    <div className="mana-bar">
      {/* ... */}
    </div>
  );
}
```

### Key conversions

| Svelte | React |
| -------- | ------- |
| `{#if}` | `{condition &&}` or `? :` |
| `{#each}` | `.map()` |
| `on:click` | `onClick` |
| `bind:value` | `value` + `onChange` |
| `let:` context | Context API + `useContext` |
| Reactive `$:` | `useEffect` or `useMemo` |

---

## Phase 5: API Integration (Day 5-6)

### Keep api/client.ts as-is (no Svelte dependency)

### Adapt stores/apiStore.ts

```typescript
import { useGameStore } from './gameStore';

export const useApiStore = create<ApiState>((set) => ({
  connected: false,
  error: null,
  connect: async (gameId) => {
    // Same logic, but update with set() instead of store.update()
  },
}));
```

### In App.tsx

```typescript
useEffect(() => {
  const gameId = new URLSearchParams(location.search).get('gameId') || 'demo-game-1';
  initializeGame(gameId);
}, []);
```

---

## Phase 6: Styling & Build (Day 6-7)

### Option A: Keep existing CSS

- Create `src/ui/styles/` folder
- Import CSS in components
- Use CSS modules: `import styles from './ManaBar.module.css'`

### Option B: Migrate to Tailwind (if time)

```bash
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

### Build verification

```bash
npm run build      # Should output dist/
npm run preview    # Test production build
```

---

## Phase 7: Testing & Polish (Day 7+)

### Unit tests (keep Vitest setup)

```bash
npm test
```

### Component tests with Vitest + React Testing Library

```bash
npm install -D @testing-library/react @testing-library/jest-dom
```

### Manual testing checklist

- [ ] Game loads from API
- [ ] SSE connects and updates board
- [ ] Mana displays correctly
- [ ] Timer counts down
- [ ] Pieces render at correct positions
- [ ] Legal actions highlight on hover
- [ ] Actions submit and sync

---

## Migration Steps Summary

1. **Day 1 morning**: Remove Svelte, install React + @vitejs/plugin-react, update vite.config.ts
2. **Day 1 afternoon**: Set up Zustand store, test store works
3. **Day 2-3**: Migrate 2-3 components (ManaBar, Timer, Board)
4. **Day 4-5**: Migrate remaining components (ActionLog, GameOver, App)
5. **Day 6**: Wire up API + SSE with stores, test integration
6. **Day 7**: Polish styles, run full test suite, deploy

---

## Files to Delete

- `src/ui/**/*.svelte` (all Svelte files)
- `svelte.config.js`

## Files to Create

- `src/ui/**/*.tsx` (React components)
- `src/ui/hooks/` (custom React hooks)
- `src/ui/stores/gameStore.ts` (Zustand/Jotai)

## Files to Keep

- `src/ui/api/client.ts` (HTTP client - no Svelte)
- `src/ui/rendering/board.ts` (hex math - pure functions)
- `src/ui/input/` (event handlers - adapt to React)
- `src/ui/types/` (TypeScript types - generic)

---

## Estimated Effort

- **Dev time**: 2-3 days (straightforward conversion)
- **Testing**: 1 day
- **Contingency**: 1 day (unforeseen issues)
- **Total**: 4-5 days

React ecosystem is much more stable than Svelte right now, so this should be the last major framework churn.
