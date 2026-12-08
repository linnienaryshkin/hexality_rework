import { Hex, equals, key } from "./hex";
import type { PlayerId } from "./pieces";
import { CROWN, TRAMPOLINE_SOURCES } from "./map";
import { GameState, findPiece, pieceAt, placePiece, removePiece } from "./state";

/**
 * The Action Stack: every action resolves by pushing Effects onto a LIFO stack.
 * Applying an effect may push follow-up effects, which resolve before anything
 * already waiting below them (depth-first). See docs/GAMEDESIGN.md#action-stack.
 *
 * Effects name pieces by id and re-check the board when popped (lazy): if the
 * piece is gone or the situation changed, the effect silently does nothing.
 */
export type Effect =
  /** Move the piece to `hex` (unless already there), then resolve what's on that hex. */
  | { type: "arrive"; pieceId: string; hex: Hex }
  /** Remove the piece. Killing a king pushes a win for the other player. */
  | { type: "kill"; pieceId: string }
  /** Atomically exchange two pieces' positions, then both arrive. */
  | { type: "swap"; aId: string; bId: string }
  /** Owner collects the ManaPickup. */
  | { type: "collect"; owner: PlayerId }
  /** Ends the game. */
  | { type: "win"; player: PlayerId };

export const MAX_STACK_EFFECTS = 100;
export const PICKUP_MANA = 3;
export const PICKUP_COOLDOWN = 3;

export const arrive = (pieceId: string, hex: Hex): Effect => ({ type: "arrive", pieceId, hex });
export const kill = (pieceId: string): Effect => ({ type: "kill", pieceId });
export const swap = (aId: string, bId: string): Effect => ({ type: "swap", aId, bId });

interface Applied {
  state: GameState;
  /** Follow-up effects, listed in resolution order (first resolves first). */
  follow: Effect[];
}

function applyEffect(state: GameState, effect: Effect): Applied | null {
  switch (effect.type) {
    case "arrive": {
      const found = findPiece(state, effect.pieceId);
      if (!found) return null;
      const { hex: current, piece } = found;
      const k = key(effect.hex);

      let next = state;
      if (!equals(current, effect.hex)) {
        if (state.board.has(k)) return null; // destination taken since the effect was queued
        next = placePiece(removePiece(state, current), effect.hex, piece);
      }

      // Trampoline: jump to the landing hex. Whoever is there dies first.
      const landing = TRAMPOLINE_SOURCES.get(k);
      if (landing) {
        const occupant = pieceAt(next, landing);
        const follow: Effect[] = [];
        if (occupant) follow.push(kill(occupant.id));
        follow.push(arrive(piece.id, landing));
        return { state: next, follow };
      }

      if (next.manaPickup === k) {
        return { state: next, follow: [{ type: "collect", owner: piece.owner }] };
      }

      if (piece.role === "king" && equals(effect.hex, CROWN)) {
        return { state: next, follow: [{ type: "win", player: piece.owner }] };
      }

      return { state: next, follow: [] };
    }

    case "kill": {
      const found = findPiece(state, effect.pieceId);
      if (!found) return null;
      const next = removePiece(state, found.hex);
      const follow: Effect[] =
        found.piece.role === "king"
          ? [{ type: "win", player: (1 - found.piece.owner) as PlayerId }]
          : [];
      return { state: next, follow };
    }

    case "swap": {
      const a = findPiece(state, effect.aId);
      const b = findPiece(state, effect.bId);
      if (!a || !b) return null;
      let next = removePiece(removePiece(state, a.hex), b.hex);
      next = placePiece(placePiece(next, b.hex, a.piece), a.hex, b.piece);
      return { state: next, follow: [arrive(a.piece.id, b.hex), arrive(b.piece.id, a.hex)] };
    }

    case "collect": {
      const mana = [...state.mana] as [number, number];
      mana[effect.owner] = Math.min(state.maxMana[effect.owner], mana[effect.owner] + PICKUP_MANA);
      return {
        state: {
          ...state,
          mana,
          manaPickup: null,
          manaPickupCooldown: PICKUP_COOLDOWN,
          manaPickupDrought: 0,
        },
        follow: [],
      };
    }

    case "win":
      return { state: { ...state, winner: effect.player }, follow: [] };
  }
}

/**
 * Resolve `initial` (listed in resolution order) and everything it triggers.
 * Stops when the stack is empty, a winner is set, or MAX_STACK_EFFECTS is hit.
 * Returns the new state plus the effects that actually applied, in order.
 */
export function resolveStack(
  state: GameState,
  initial: Effect[]
): { state: GameState; events: Effect[] } {
  const stack: Effect[] = [];
  const pushAll = (effects: Effect[]) => {
    for (let i = effects.length - 1; i >= 0; i--) stack.push(effects[i]);
  };

  const events: Effect[] = [];
  let current = state;
  pushAll(initial);

  while (stack.length > 0 && current.winner === null && events.length < MAX_STACK_EFFECTS) {
    const effect = stack.pop()!;
    const applied = applyEffect(current, effect);
    if (!applied) continue;
    current = applied.state;
    events.push(effect);
    pushAll(applied.follow);
  }

  return { state: current, events };
}
