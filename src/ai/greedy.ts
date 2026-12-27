import { distance } from "../engine/hex";
import type { Hex } from "../engine/hex";
import { CROWN, PLAYER_ACTORS, act, endTurn, getLegalActions, write } from "../engine/game";
import type { LegalAction } from "../engine/game";
import type { ActorId, Board, GameConfig, LogAction } from "../engine/model";

export type Difficulty = "easy" | "medium" | "hard";

/** Search depth in actions (plies) */
const DEPTH: Record<Difficulty, number> = { easy: 2, medium: 3, hard: 5 };

/** Node budget per pickAction: past it, branches are scored statically so a move never stalls. */
const NODE_BUDGET = 200_000;
let nodesLeft = NODE_BUDGET;

const WIN_SCORE = 100_000;
const CROWN_PROXIMITY = 120;
const REGICIDE_THREAT = 200;
const PIECE_VALUE = 300;
const KING_SAFETY = 150;
const APPROACH = 40;
const EXPOSURE = 120;

/** Hexes a piece can hit next turn: its walk plus its attack range (rough). */
const THREAT_REACH: Record<string, number> = {
  king: 2,
  soldier: 2,
  witch: 2,
  archer: 3,
  assassin: 3,
  ghost: 3,
};

const opponentOf = (actor: ActorId): ActorId =>
  actor === PLAYER_ACTORS[0] ? PLAYER_ACTORS[1] : PLAYER_ACTORS[0];

const searchCtx = (config: GameConfig) => ({ config, now: 0, rng: () => 0.99 });

function findKingHex(board: Board, owner: ActorId): Hex | null {
  for (const piece of Object.values(board.pieces)) {
    if (piece.type === "king" && piece.owner === owner) return piece.hex;
  }
  return null;
}

function evaluate(board: Board, aiPlayer: ActorId): number {
  if (board.winner === aiPlayer) return WIN_SCORE;
  if (board.winner !== null) return -WIN_SCORE;

  let score = 0;
  const opponent = opponentOf(aiPlayer);
  const myKingHex = findKingHex(board, aiPlayer);
  const enemyKingHex = findKingHex(board, opponent);

  if (myKingHex) {
    const distToCenter = distance(myKingHex, CROWN);
    score += CROWN_PROXIMITY * (4 - distToCenter);
  }

  if (enemyKingHex) {
    const enemyDistToCenter = distance(enemyKingHex, CROWN);
    score -= CROWN_PROXIMITY * (4 - enemyDistToCenter);
  }

  let myPieces = 0;
  let enemyPieces = 0;
  const pieces = Object.values(board.pieces).filter((p) => p.type !== "mana");

  for (const piece of pieces) {
    if (piece.owner === aiPlayer && piece.type !== "king") {
      myPieces++;
      if (enemyKingHex) {
        const dist = distance(piece.hex, enemyKingHex);
        if (dist <= 2) score += REGICIDE_THREAT * (3 - dist);
      }
    }

    if (piece.owner === opponent && piece.type !== "king") {
      enemyPieces++;
      if (myKingHex) {
        const dist = distance(piece.hex, myKingHex);
        if (dist <= 2) score -= KING_SAFETY * (3 - dist);
      }
    }
  }

  score += PIECE_VALUE * (myPieces - enemyPieces);

  if (!myKingHex && !enemyKingHex) {
    for (const piece of pieces) {
      if (piece.owner !== aiPlayer) continue;
      let nearest = Infinity;
      for (const other of pieces) {
        if (other.owner === aiPlayer) continue;
        nearest = Math.min(nearest, distance(piece.hex, other.hex));
      }
      if (nearest !== Infinity) score -= APPROACH * nearest;
    }
  }

  for (const piece of pieces) {
    for (const other of pieces) {
      if (other.owner === piece.owner) continue;
      if (distance(piece.hex, other.hex) > (THREAT_REACH[other.type] ?? 2)) continue;
      score += piece.owner === aiPlayer ? -EXPOSURE : EXPOSURE;
    }
  }

  return score;
}

function orderedActions(board: Board, config: GameConfig): LegalAction[] {
  const actions: LegalAction[] = [];
  for (const piece of Object.values(board.pieces)) {
    if (piece.type === "mana") continue;
    actions.push(...getLegalActions(board, piece.hex, config));
  }
  actions.sort((a, b) => {
    const aScore =
      a.overlay === "attack" ? 0 : a.actionId === "walk" || a.actionId === "fly" ? 1 : 2;
    const bScore =
      b.overlay === "attack" ? 0 : b.actionId === "walk" || b.actionId === "fly" ? 1 : 2;
    return aScore - bScore;
  });
  return actions;
}

function applySafe(board: Board, by: ActorId, action: LogAction, config: GameConfig): Board {
  return write(board, { by, action }, searchCtx(config))?.board ?? board;
}

function minimax(
  board: Board,
  config: GameConfig,
  aiPlayer: ActorId,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean
): number {
  if (board.winner !== null || depth === 0 || --nodesLeft < 0) {
    return evaluate(board, aiPlayer);
  }

  const current = board.actorTurn ?? aiPlayer;
  const actions = orderedActions(board, config);
  const afterEndTurn = applySafe(board, current, endTurn(), config);
  let best = minimax(afterEndTurn, config, aiPlayer, depth - 1, alpha, beta, !maximizing);
  if (maximizing) alpha = Math.max(alpha, best);
  else beta = Math.min(beta, best);

  for (const action of actions) {
    if (alpha >= beta) break;
    const next = applySafe(board, current, act(action.actionId, action.from, action.to), config);
    const score = minimax(next, config, aiPlayer, depth - 1, alpha, beta, maximizing);
    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
  }
  return best;
}

export function pickAction(
  board: Board,
  config: GameConfig,
  aiPlayer: ActorId,
  difficulty: Difficulty
): LogAction {
  const depth = DEPTH[difficulty];
  nodesLeft = NODE_BUDGET;
  const current = board.actorTurn ?? aiPlayer;
  const actions = orderedActions(board, config);

  let bestScore = minimax(
    applySafe(board, current, endTurn(), config),
    config,
    aiPlayer,
    depth - 1,
    -Infinity,
    Infinity,
    false
  );
  let bestAction: LegalAction | null = null;

  for (const action of actions) {
    const next = applySafe(board, current, act(action.actionId, action.from, action.to), config);
    const score = minimax(next, config, aiPlayer, depth - 1, -Infinity, Infinity, true);
    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  }

  if (!bestAction) return endTurn();
  return act(bestAction.actionId, bestAction.from, bestAction.to);
}
