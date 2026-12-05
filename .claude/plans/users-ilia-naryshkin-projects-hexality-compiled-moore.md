# Plan: Unit Pool Redesign

## Context

Simplify the piece roster: one king, 3 unique heroes, 2 repeatable minion types. This makes the draft cleaner and reduces implementation surface while keeping strategic depth through hero uniqueness.

## Changes to GAMEDESIGN.md

### King Variants → King (single entry)

Remove the 4-variant table. Replace with a single king entry:

| King    | Ability | Cost | Description                        |
| ------- | ------- | ---- | ---------------------------------- |
| 👑 King | Rally   | 2    | Pull target ally 1 hex toward king |

King can also melee-attack adjacent enemies (cost TBD).

### Unit Pool → Heroes + Minions

**Heroes** (unique — one per squad, can melee-attack):

| Hero       | Move | Melee Attack | Ability | Range | Cost | Description                                             |
| ---------- | ---- | ------------ | ------- | ----- | ---- | ------------------------------------------------------- |
| 🔮 Witch   | 1    | adj          | Swap    | 3     | 3    | Swap positions of any two pieces within range 3         |
| ⛓️ Jailer | 1    | adj          | Lock    | 2     | 2    | Target enemy cannot move next turn                      |
| 🧲 Magnet  | 1    | adj          | Pull    | 2     | 2    | Drag target enemy 1–2 hexes toward Magnet               |

**Minions** (repeatable — multiple copies allowed per squad):

| Minion      | Move | Ability           | Range | Cost | Description                              |
| ----------- | ---- | ----------------- | ----- | ---- | ---------------------------------------- |
| ⚔️ Soldier | 1    | Melee Attack      | adj   | 1    | Move 1 hex, kill adjacent enemy          |
| 🏹 Archer   | 1    | Shoot (kill)      | 3     | 2    | Kill target at range 3, requires LoS     |

### Draft System update

- Pool: 1 king + 3 hero types + 2 minion types
- Each player gets: the king + up to 3 heroes (one of each) + N minions filling remaining budget
- Heroes are unique: at most one of each per squad
- Minions are repeatable: squad can have multiple Soldiers and/or Archers

### Piece Rules update

- All heroes and king can melee-attack adjacent enemies (cost TBD)
- Remove: "Enemy king is never a valid attack target" — kings can be attacked in melee by heroes/king

## Files to change

1. `docs/GAMEDESIGN.md` — update King Variants, Unit Pool, Draft System, Piece Rules sections
2. (later, once design approved) `src/engine/pieces.ts` — update piece type definitions and stat tables
3. (later) `src/engine/game.ts` — update draft logic, hero uniqueness constraint, king melee attack

## Verification

- Read updated GAMEDESIGN.md and confirm tables are correct
- After src changes: `npx tsc --noEmit` passes, `npm test -- --run` passes
