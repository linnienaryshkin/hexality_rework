# Graphic Design Document

## Core Principle: Ambient UI

The board *is* the interface. Every pixel of screen space belongs to the game world.
No panels, no sidebars, no chrome around the board. If information can't live on or
immediately adjacent to the board, it doesn't belong on the main screen.

## Principles

### 1. Zero assets

All visuals are produced in code — SVG geometry, emoji, CSS. No image files, no sprite
sheets, no external fonts beyond the system serif. This keeps the game instant-loading,
fully forkable, and easy to modify.

### 2. Information lives where it's relevant

Mana belongs near the player's side of the board, not in a sidebar.
The timer belongs next to the active player's mana, not in a header.
Piece stats are discoverable on the piece itself (tap/hover), not in a legend panel.

### 3. Nothing competes with the board

UI elements outside the board are dim by default and only become visible when the player
needs them. A settings icon exists; it does not announce itself. The board always has the
highest visual weight on screen.

### 4. Feedback only when caused

Animations, sounds, and highlights fire in response to player-caused events.
They confirm actions; they do not entertain between actions.

### 5. Mobile-first, desktop-inherits

The layout is designed for the smallest screen first. The board fills the viewport.
On larger screens it simply centers and scales up — no extra elements appear just because
space is available.

## Main Screen Layout

Four elements, nothing else:

```
┌─────────────────────────┐
│  ●●○○○  (opponent mana) │  thin strip, top edge
│                         │
│      [ board SVG ]      │  fills remaining space
│                         │
│  ●●●●○○  (player mana)  │  thin strip, bottom edge
│                      ⚙  │  settings icon, dim, bottom-right corner
└─────────────────────────┘
```

The timer appears inline next to the active player's mana strip when the countdown starts.
It replaces nothing — it appends to the strip and fades away when the turn ends.
