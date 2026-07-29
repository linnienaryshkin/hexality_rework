import { hex, distance } from "../engine/hex";
import type { Hex } from "../engine/hex";
import type { PlayerId } from "../engine/pieces";
import type { GameState } from "../engine/state";
import { getLegalMoves, applyAction, endTurn } from "../engine/game";
import type { Action, LegalMove } from "../engine/game";

export type Difficulty = "easy" | "medium" | "hard";

const DEPTH: Record<Difficulty, number> = { easy: 1, medium: 3, hard: 5 };

const WIN_SCORE   = 100_000;
const ATTACK_SCORE =    500;
const RESCUE_STEP  =     80;
const KING_ADVANCE =     40;

function findKingHex(state: GameState, owner: PlayerId): Hex | null {
  for (const [k, piece] of state.board) {
    if (piece.type === "king" && piece.owner === owner) {
      const [q, r] = k.split(",").map(Number);
      return { q, r };
    }
  }
  return null;
}

function evaluate(state: GameState, aiPlayer: PlayerId): number {
  if (state.winner === aiPlayer) return WIN_SCORE;
  if (state.winner !== null)     return -WIN_SCORE;

  let score = 0;
  const humanPlayer = (1 - aiPlayer) as PlayerId;
  const aiKingHex   = findKingHex(state, aiPlayer);

  for (const [k, piece] of state.board) {
    const [q, r] = k.split(",").map(Number);
    const h = { q, r };

    if (piece.owner === aiPlayer && piece.type !== "king" && aiKingHex) {
      score += RESCUE_STEP * (8 - distance(h, aiKingHex));
    }

    if (piece.owner === aiPlayer && piece.type === "king") {
      let minDist = 99;
      for (const [k2, p2] of state.board) {
        if (p2.owner === aiPlayer && p2.type !== "king") {
          const [q2, r2] = k2.split(",").map(Number);
          minDist = Math.min(minDist, distance(h, { q: q2, r: r2 }));
        }
      }
      score += KING_ADVANCE * (8 - minDist);
    }

    if (piece.owner === humanPlayer && piece.type !== "king") {
      score -= ATTACK_SCORE;
    }
  }

  return score;
}

/** Legal moves ordered so alpha-beta prunes more: attacks and rescue moves first. */
function orderedMoves(state: GameState): LegalMove[] {
  const moves: LegalMove[] = [];
  for (const [k] of state.board) {
    const [q, r] = k.split(",").map(Number);
    moves.push(...getLegalMoves(state, { q, r }));
  }
  // attacks before moves — more likely to cause cutoffs
  moves.sort((a, b) => (a.kind === "attack" ? -1 : 1) - (b.kind === "attack" ? -1 : 1));
  return moves;
}

/**
 * Minimax with alpha-beta pruning.
 *
 * `maximizing` is true when it's the aiPlayer's turn.
 * Returns the heuristic score of the subtree.
 *
 * Each call represents one action within a turn, not a full turn.
 * After every action we also consider ending the turn (opponent plays next).
 */
function minimax(
  state: GameState,
  aiPlayer: PlayerId,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
): number {
  if (state.winner !== null || depth === 0) return evaluate(state, aiPlayer);

  const moves = orderedMoves(state);

  if (maximizing) {
    // Also consider ending the turn right now (gives opponent their turn)
    const afterEndTurn = endTurn(state);
    let best = minimax(afterEndTurn, aiPlayer, depth - 1, alpha, beta, false);
    alpha = Math.max(alpha, best);

    for (const move of moves) {
      if (alpha >= beta) break; // beta cutoff
      const next = applyAction(state, { kind: move.kind, from: move.from, to: move.to });
      const score = minimax(next, aiPlayer, depth - 1, alpha, beta, true);
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    }
    return best;
  } else {
    const afterEndTurn = endTurn(state);
    let best = minimax(afterEndTurn, aiPlayer, depth - 1, alpha, beta, true);
    beta = Math.min(beta, best);

    for (const move of moves) {
      if (alpha >= beta) break; // alpha cutoff
      const next = applyAction(state, { kind: move.kind, from: move.from, to: move.to });
      const score = minimax(next, aiPlayer, depth - 1, alpha, beta, false);
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    return best;
  }
}

/**
 * Return the single best action for the current player given the difficulty,
 * or end-turn if no move improves on passing.
 */
export function pickAction(state: GameState, aiPlayer: PlayerId, difficulty: Difficulty): Action {
  const depth = DEPTH[difficulty];
  const moves = orderedMoves(state);

  // Baseline: what happens if we just end the turn now
  const endTurnScore = minimax(endTurn(state), aiPlayer, depth - 1, -Infinity, Infinity, false);
  let bestScore = endTurnScore;
  let bestMove: LegalMove | null = null;

  for (const move of moves) {
    const next = applyAction(state, { kind: move.kind, from: move.from, to: move.to });
    const score = minimax(next, aiPlayer, depth - 1, -Infinity, Infinity, true);
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  if (!bestMove) return { kind: "end-turn", to: hex(0, 0) };
  return { kind: bestMove.kind, from: bestMove.from, to: bestMove.to };
}
