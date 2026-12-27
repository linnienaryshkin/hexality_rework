import { useGameStore } from "../stores/gameStore";

export function useGame() {
  const game = useGameStore();

  return {
    board: game.board,
    log: game.log,
    processed: game.processed,
    currentPlayer: game.currentPlayer,
    mana: game.mana,
    maxMana: game.maxMana,
    turn: game.turn,
    winner: game.winner,
    winReason: game.winReason,
    timeRemaining: game.timeRemaining,
  };
}

export function useGameActions() {
  return {
    setGameState: useGameStore((state) => state.setGameState),
    updateBoard: useGameStore((state) => state.updateBoard),
    updateMeta: useGameStore((state) => state.updateMeta),
    tick: useGameStore((state) => state.tick),
    reset: useGameStore((state) => state.reset),
  };
}

export function useIsGameOver() {
  const winner = useGameStore((state) => state.winner);
  return winner !== null;
}

export function useMyMana() {
  return useGameStore((state) => state.mana[0]);
}

export function useOpponentMana() {
  return useGameStore((state) => state.mana[1]);
}
