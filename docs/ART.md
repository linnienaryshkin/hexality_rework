# Art & UI/UX Direction

Learn [Game Design Document](./GAMEDESIGN.md) first; UI is shaped by gameplay meaning.

## UI Architecture

> UI describes how the game is presented to players: layout, information flow, and interaction feedback.

### Gameplay Screen Layout

```
┌───────────────────────────────────────────────────┐
│ (menu)         Actor 1 Info: Mana                 │
├──────────────┬──────────────────┬─────────────────┤
│              │                  │                 │
│  ACTION LOG  │   BOARD          │   TIMER & INFO  │
│              │   (Hex Grid)     │   Clock, Turn   │
│  scrollable  │   (scrollable)   │                 │
│  text panel  │                  │                 │
│  one line    │                  │                 │
│  per action  │                  │                 │
│              │                  │                 │
│              │                  │                 │
├──────────────┴──────────────────┴─────────────────┤
│                Actor 2 Info: Mana                 │
└───────────────────────────────────────────────────┘
```

**Regions:**

- **Left**: Action Log — scrollable plaintext, one line per action, newest at bottom.
- **Center**: Board — hex grid (clickable, responsive).
- **Right**: Timer and actor info — clock, whose turn, turn count.
- **Top & Bottom**: Actor mana — real-time display.

---

## Board Rendering

### Hex Grid

- **Shape**: Pointy-top hexagons, axial coords (q/r).
- **Size**: Radius 4.
- **Crown**: Center hex, visually distinct.
- **Stones**: Obstacles, impassable, visually blocked.
- **Trampolines**: Pairs of special hexes. Landing destination is highlighted when occupied.
- **Mana Pickup**: Spawns on empty non-special hexes. Visually distinct and animated.

### Rendering Layers (Back to Front)

```
Layer 1: Hex Grid
  Hex backgrounds, Crown, Stones, empty hexes

Layer 2: Interactive Overlays
  Hover highlights, selected piece, legal targets, range previews

Layer 3: Pieces
  Kings, Heroes, Minions (scaled by role)

Layer 4: Effects
  Attack animations, movement arcs, trampoline jumps, pickups
```

---

## Player Interaction

### Click Flow

```
Player clicks piece
  ↓ (preview phase, no cost)
Highlight piece + legal actions
  ↓
Player clicks target hex
  ↓
Validate action (cost, range, LoS, board state)
  ├─ Invalid → log as skipped, return to piece selection
  └─ Valid → deduct mana, apply board change
    ↓
Check triggers (trampoline, pickup, crown, regicide)
  ├─ Yes → write follow-ups to log
  └─ No → continue
    ↓
Play animation + update action log
  ↓
Mana available & legal actions exist?
  ├─ Yes → return to piece selection
  └─ No → auto-end turn (3s grace) → opponent's turn
```

---

## Action Log

### Format

Each action is one line of readable plaintext.

```
Turn 1   Actor 1 King walks from E12 to E11
Turn 1   Actor 1 Archer shoots E10, kills Actor 2 Soldier
Turn 1   Actor 1 Mana spent 2 (exhaustion: 1)
Turn 2   Actor 2 Soldier melees King (invalid: moved)
Turn 2   Actor 2 King trampoline jump: E5 → E14, kills Archer
Turn 2   Actor 2 Mana pickup collected +3
Turn 3   ⚠ Actor 1 no legal actions, turn ended
Turn 4   🏆 Actor 1 wins: King reached Crown
```

### Line Format

- **Turn**: `Turn N`
- **Actor**: `Actor 1` or `Actor 2`
- **Piece**: Name (King, Archer, etc.)
- **Action**: Verb and details
- **Outcome**: Killed, moved, spent, invalid, etc.
- **Special**: Skipped, chains, victories.

---

## Mana UI

### Display

Top (Actor 1) and bottom (Actor 2). Real-time updates.

```
Actor 1  |  3/N Mana  |  Exhaustion: [■ ■ □]  |  +1 max next turn
```

**Elements:**

- **Pool**: Current / Max.
- **Bar**: Visual representation.
- **Exhaustion**: One mark per piece that acted this turn. Resets on `endTurn`.
- **Max mana**: Hint for next turn.

**Behavior:**

- Refills on turn start (animated).
- Depletes on each action (animated).
- Exhaustion resets at turn end.

---

## Timer & Info

### Display (Right Column)

```
⏱ 45s

Actor 1's Turn
Turn 4
```

**Elements:**

- **Clock**: Seconds remaining, counts from N sec.
- **Current actor**: Whose turn.
- **Turn number**: Count of complete turns.

**Behavior:**

- At 10s remaining, visual warning.
- At 0s, auto-end turn is written to log.
- During grace period (mana exhausted or no moves), timer is muted.

---

## Piece Display

### Piece States

- **Selected**: Highlighted, pulsing or glowing.
- **Hovering**: Subtle highlight.
- **Exhausted**: Marked to show it has acted.
- **Dead**: Animated fade, then removed.

### Animation

Each action has brief visual feedback:

- **Walk**: Linear movement between hexes.
- **Melee / Shoot**: Flash, target kill.
- **Pull / Scare**: Arc to new hex.
- **Swap**: Both pieces exchange places.
- **Strike**: Teleport to target, kill.
- **Fly**: Arc over obstacles, land.
- **Trampoline Jump**: High arc to landing hex.
- **Pickup Collect**: Glow, fade into piece.
- **Death**: Fade out, remove.

---

## Win Conditions

### Victory Overlay

When game ends, freeze board and show summary:

```
┌──────────────────────┐
│   🏆 ACTOR 1 WINS    │
│                      │
│   Reason:            │
│   King reached Crown │
│                      │
│   [Board remains]    │
│                      │
│   [ Menu ] [ Replay ]│
└──────────────────────┘
```

**Content:**

- Winner and reason (Regicide, Crown, Annihilation).
- Final board state (frozen, visible).
- Options to continue.

---

## Responsive Behavior

### Desktop

- Left: Action Log (fixed width, scrollable).
- Center: Board (scales to available space).
- Right: Timer & info (fixed width).
- Top & bottom: Mana bars (full width).

### Tablet

- Left column shrinks or hides (drawer or tab).
- Board takes more space.

### Mobile

- Single column, stacked vertically.
- Board scales to viewport.
- Mana bars below board.
- Action log becomes drawer.
- Timer overlays in corner.

---

## Interaction & Feedback

### Keyboard Shortcuts

- **Arrow Keys**: Navigate hexes or cycle pieces.
- **Enter**: Confirm selection.
- **Escape**: Deselect.
- **Space**: End turn.
- **Tab**: Cycle through own pieces.

### Real-Time Feedback

- Action log updates after every action (even skipped).
- Mana bar animates on spend.
- Piece animations play immediately after validation.
- Hover highlights show legal moves without commitment.
- Selected piece is visually distinct.

---

## Accessibility

### For All Players

- Action Log is plaintext and readable: no jargon, clear outcome.
- Hex grid is symmetric and predictable.
- All clickable regions are keyboard-navigable.

### For Developers

- UI reads from ENGINE only; never duplicates state.
- Animation is decorative, not required.
- Action Log entries are deterministic from LOG entries.

---

## Summary

UI is **board-first**: the hex grid is the primary interface, all state is visible, and all interactions are hex-targeted. Supporting panels (log, mana, timer) provide context and feedback without cluttering the core interaction surface. Animations and log entries explain every outcome to both players in real time.
