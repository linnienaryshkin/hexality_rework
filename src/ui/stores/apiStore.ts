import { create } from "zustand";
import { apiClient, APIError } from "../api/client";
import { useGameStore } from "./gameStore";
import { useGameFlowStore } from "./gameFlowStore";
import type { LogEntry, BoardOp, Board } from "@engine";
import { EMPTY_BOARD } from "@engine";

export interface APIStoreState {
  connected: boolean;
  error: APIError | null;
  lastSync: number;
  offset: number;
}

interface APIStoreActions {
  connect: (gameId: string, initialOffset?: number) => Promise<void>;
  disconnect: () => void;
  postAction: (action: unknown, currentOffset: number) => Promise<boolean>;
}

const initialState: APIStoreState = {
  connected: false,
  error: null,
  lastSync: Date.now(),
  offset: 0,
};

function getHexKey(hex: { q: number; r: number }): string {
  return `${hex.q},${hex.r}`;
}

function extractMana(board: Board): [number, number] {
  const actor1 = board.actors["1"];
  const actor2 = board.actors["2"];
  return [actor1?.mana ?? 0, actor2?.mana ?? 0];
}

function extractMaxMana(board: Board): [number, number] {
  const actor1 = board.actors["1"];
  const actor2 = board.actors["2"];
  return [actor1 ? Math.min(actor1.turns + 0, 6) : 1, actor2 ? Math.min(actor2.turns + 0, 6) : 1];
}

function applyBoardOps(currentBoard: Board, ops: BoardOp[]): Board {
  let board = { ...currentBoard };

  for (const op of ops) {
    if (op.op === "cell") {
      board.hexes = { ...board.hexes, [getHexKey(op.cell.hex)]: op.cell };
    } else if (op.op === "piece") {
      board.pieces = { ...board.pieces, [op.piece.id]: op.piece };
    } else if (op.op === "pieceRemove") {
      const newPieces = { ...board.pieces };
      delete newPieces[op.id];
      board.pieces = newPieces;
    } else if (op.op === "actor") {
      board.actors = { ...board.actors, [op.actor.id]: op.actor };
    } else if (op.op === "turn") {
      board = {
        ...board,
        actorTurn: op.actor,
        turnDeadline: op.deadline,
      };
    } else if (op.op === "phase") {
      board = {
        ...board,
        phase: op.phase,
        phaseComment: op.comment,
        winner: op.winner,
      };
    }
  }

  return board;
}

let unsubscribe: (() => void) | null = null;

export const useAPIStore = create<APIStoreState & APIStoreActions>((set) => ({
  ...initialState,
  connect: async (gameId: string, initialOffset: number = 0) => {
    apiClient.setGameId(gameId);

    set({
      connected: true,
      error: null,
      offset: initialOffset,
    });

    try {
      const summary = await apiClient.getFullGame();
      const startOffset = Math.max(initialOffset, summary.log.length);
      const gameStore = useGameStore.getState();
      const flowStore = useGameFlowStore.getState();

      gameStore.setGameState({
        board: summary.board,
        log: summary.log,
        processed: startOffset,
        currentPlayer: (summary.board.actorTurn === "1" ? 0 : 1) as 0 | 1,
        mana: extractMana(summary.board),
        maxMana: extractMaxMana(summary.board),
        turn: 1,
        winner: summary.board.winner ? (summary.board.winner === "1" ? 0 : 1) : null,
        winReason: summary.board.phaseComment,
      });

      // Update game flow state
      flowStore.enterGame(summary);
      set((state) => ({ ...state, offset: startOffset }));

      unsubscribe = await apiClient.subscribeToLog(
        startOffset,
        (entry) => {
          const logEntry = entry as LogEntry;

          if (!logEntry || typeof logEntry !== "object" || !("offset" in logEntry)) {
            console.error("Invalid log entry:", entry);
            return;
          }

          gameStore.update((current) => {
            let board = current.board || EMPTY_BOARD;

            if (logEntry.diff && logEntry.diff.length > 0) {
              board = applyBoardOps(board, logEntry.diff);
            }

            const newOffset = logEntry.offset + 1;
            const currentPlayer =
              board.actorTurn === "1" ? 0 : board.actorTurn === "2" ? 1 : current.currentPlayer;
            const winner = board.winner ? (board.winner === "1" ? 0 : 1) : null;

            return {
              ...current,
              board,
              log: [...current.log, logEntry],
              processed: newOffset,
              currentPlayer: currentPlayer as 0 | 1,
              mana: extractMana(board),
              maxMana: extractMaxMana(board),
              winner: winner as 0 | 1 | null,
              winReason: board.winner ? board.phaseComment || "Victory!" : current.winReason,
            };
          });

          set((state) => ({
            ...state,
            lastSync: Date.now(),
            offset: logEntry.offset + 1,
          }));
        },
        (err) => {
          set({
            connected: false,
            error: err,
          });
        }
      );
    } catch (err) {
      const error =
        err instanceof Error
          ? new APIError("CONNECT_ERROR", err.message, 500)
          : new APIError("CONNECT_ERROR", "Unknown error", 500);

      set({
        connected: false,
        error,
      });
    }
  },

  disconnect: () => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }

    set({ connected: false });
  },

  postAction: async (action: unknown, currentOffset: number) => {
    if (!action) return false;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await apiClient.postAction(action as any, currentOffset);

    if (result instanceof APIError) {
      set((state) => ({
        ...state,
        error: result,
      }));
      return false;
    }

    return true;
  },
}));

export async function initializeGame(gameId: string): Promise<void> {
  useGameStore.getState().reset();
  await useAPIStore.getState().connect(gameId, 0);
}

export async function loadGameFromInvite(gameId: string, _inviteCode: string): Promise<void> {
  await initializeGame(gameId);
}
