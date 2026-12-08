import { hex, distance } from "../engine/hex";
import type { Hex } from "../engine/hex";
import type { PlayerId } from "../engine/pieces";
import type { GameState } from "../engine/state";
import { getLegalActions, applyAction, endTurn, CROWN } from "../engine/game";
import type { Action, LegalAction } from "../engine/game";

export type Difficulty = "easy" | "medium" | "hard";

const DEPTH: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

const WIN_SCORE = 100_000;
const CROWN_PROXIMITY = 120;
const REGICIDE_THREAT = 200;
const PIECE_VALUE = 300;
const KING_SAFETY = 150;

function findKingHex(state: GameState, owner: PlayerId): Hex | null {
  for (const [k, piece] of state.board) {
    if (piece.role === "king" && piece.owner === owner) {
      const [q, r] = k.split(",").map(Number);
      return { q, r };
    }
  }
  return null;
}

function evaluate(state: GameState, aiPlayer: PlayerId): number {
  if (state.winner === aiPlayer) return WIN_SCORE;
  if (state.winner !== null) return -WIN_SCORE;

  let score = 0;
  const opponent = (1 - aiPlayer) as PlayerId;
  const myKingHex = findKingHex(state, aiPlayer);
  const enemyKingHex = findKingHex(state, opponent);

  // Crown proximity: reward own king being close to center
  if (myKingHex) {
    const distToCenter = distance(myKingHex, CROWN);
    score += CROWN_PROXIMITY * (4 - distToCenter);
  }

  // Penalize enemy king being close to center
  if (enemyKingHex) {
    const enemyDistToCenter = distance(enemyKingHex, CROWN);
    score -= CROWN_PROXIMITY * (4 - enemyDistToCenter);
  }

  let myPieces = 0;
  let enemyPieces = 0;

  for (const [k, piece] of state.board) {
    const [q, r] = k.split(",").map(Number);
    const h = { q, r };

    if (piece.owner === aiPlayer && piece.role !== "king") {
      myPieces++;
      // Bonus for being near enemy king (regicide threat)
      if (enemyKingHex) {
        const dist = distance(h, enemyKingHex);
        if (dist <= 2) score += REGICIDE_THREAT * (3 - dist);
      }
    }

    if (piece.owner === opponent && piece.role !== "king") {
      enemyPieces++;
      // Penalize enemy near own king (king safety)
      if (myKingHex) {
        const dist = distance(h, myKingHex);
        if (dist <= 2) score -= KING_SAFETY * (3 - dist);
      }
    }
  }

  // Material advantage
  score += PIECE_VALUE * (myPieces - enemyPieces);

  return score;
}

function orderedActions(state: GameState): LegalAction[] {
  const actions: LegalAction[] = [];
  for (const [k] of state.board) {
    const [q, r] = k.split(",").map(Number);
    actions.push(...getLegalActions(state, { q, r }));
  }
  // Sort: attacks first (regicide threats), then walks toward center, then rest
  actions.sort((a, b) => {
    const aScore = a.overlay === "attack" ? 0 : a.kind === "walk" ? 1 : 2;
    const bScore = b.overlay === "attack" ? 0 : b.kind === "walk" ? 1 : 2;
    return aScore - bScore;
  });
  return actions;
}

function minimax(
  state: GameState,
  aiPlayer: PlayerId,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean
): number {
  if (state.winner !== null || depth === 0) return evaluate(state, aiPlayer);

  const actions = orderedActions(state);

  if (maximizing) {
    const afterEndTurn = endTurn(state);
    let best = minimax(afterEndTurn, aiPlayer, depth - 1, alpha, beta, false);
    alpha = Math.max(alpha, best);

    for (const action of actions) {
      if (alpha >= beta) break;
      const next = applyAction(state, {
        kind: action.kind,
        from: action.from,
        to: action.to,
        actionId: action.actionId,
      });
      const score = minimax(next, aiPlayer, depth - 1, alpha, beta, true);
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    }
    return best;
  } else {
    const afterEndTurn = endTurn(state);
    let best = minimax(afterEndTurn, aiPlayer, depth - 1, alpha, beta, true);
    beta = Math.min(beta, best);

    for (const action of actions) {
      if (alpha >= beta) break;
      const next = applyAction(state, {
        kind: action.kind,
        from: action.from,
        to: action.to,
        actionId: action.actionId,
      });
      const score = minimax(next, aiPlayer, depth - 1, alpha, beta, false);
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    return best;
  }
}

export function pickAction(state: GameState, aiPlayer: PlayerId, difficulty: Difficulty): Action {
  const depth = DEPTH[difficulty];
  const actions = orderedActions(state);

  const endTurnScore = minimax(endTurn(state), aiPlayer, depth - 1, -Infinity, Infinity, false);
  let bestScore = endTurnScore;
  let bestAction: LegalAction | null = null;

  for (const action of actions) {
    const next = applyAction(state, {
      kind: action.kind,
      from: action.from,
      to: action.to,
      actionId: action.actionId,
    });
    const score = minimax(next, aiPlayer, depth - 1, -Infinity, Infinity, true);
    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  }

  if (!bestAction) return { kind: "end-turn", to: hex(0, 0) };
  return {
    kind: bestAction.kind,
    from: bestAction.from,
    to: bestAction.to,
    actionId: bestAction.actionId,
  };
}
