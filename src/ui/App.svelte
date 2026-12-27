<script lang="ts">
  import { onMount } from "svelte";
  import ManaBar from "./components/ManaBar.svelte";
  import Timer from "./components/Timer.svelte";
  import ActionLog from "./components/ActionLog.svelte";
  import Board from "./components/Board.svelte";
  import GameOver from "./components/GameOver.svelte";
  import { game } from "./stores/game";
  import { ui } from "./stores/ui";

  let logEntries: Array<{
    id: string;
    text: string;
    player: 0 | 1 | null;
    isEvent: boolean;
  }> = [];

  let selectedPiece: string | null = null;
  let hoverHex: string | null = null;
  const legalTargets = new Set<string>();

  game.subscribe((_state) => {
    // Update from store
  });

  ui.subscribe((state) => {
    selectedPiece = state.selectedPieceId;
    hoverHex = state.hoverHex;
  });

  onMount(() => {
    // Initialize game
    logEntries = [
      {
        id: "1",
        text: "Game started",
        player: null,
        isEvent: true,
      },
    ];
  });

  function handleHexClick(hex: string): void {
    console.log("Clicked hex:", hex);
  }

  function handleHexHover(hex: string | null): void {
    ui.setHoverHex(hex);
  }

  function handleEndTurn(): void {
    console.log("End turn clicked");
  }
</script>

<div class="app">
  <ManaBar player={1} current={3} max={3} exhaustion={0} />

  <div class="main-container">
    <div class="sidebar-left">
      <ActionLog entries={logEntries} />
    </div>

    <div class="board-container">
      <Board
        boardState={$game.board}
        {selectedPiece}
        {hoverHex}
        {legalTargets}
        onHexClick={handleHexClick}
        onHexHover={handleHexHover}
      />
    </div>

    <div class="sidebar-right">
      <Timer
        timeRemaining={$game.timeRemaining}
        currentPlayer={$game.currentPlayer}
        turnNumber={$game.turn}
        onTimeOut={handleEndTurn}
      />
    </div>
  </div>

  <ManaBar player={0} current={2} max={3} exhaustion={1} />

  {#if $game.winner !== null}
    <GameOver
      winner={$game.winner}
      reason={$game.winReason || ""}
      onReplay={() => console.log("Replay")}
      onMenu={() => console.log("Menu")}
    />
  {/if}
</div>

<style>
  :global(body) {
    margin: 0;
    padding: 0;
    background: #110900;
    background-image: radial-gradient(ellipse at 50% 0%, #2a1400 0%, #110900 70%);
    color: #e8d5b0;
    font-family: "Georgia", serif;
    overflow: hidden;
  }

  :global(html, body) {
    width: 100%;
    height: 100%;
  }

  :global(#app) {
    width: 100vw;
    height: 100vh;
  }

  .app {
    display: flex;
    flex-direction: column;
    width: 100vw;
    height: 100vh;
    background: #110900;
  }

  .main-container {
    flex: 1;
    display: grid;
    grid-template-columns: 160px 1fr 180px;
    gap: 12px;
    padding: 12px;
    overflow: hidden;
  }

  .sidebar-left {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .board-container {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
  }

  .sidebar-right {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
  }

  @media (max-width: 1024px) {
    .main-container {
      grid-template-columns: 1fr;
    }

    .sidebar-left,
    .sidebar-right {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .app {
      grid-template-columns: 1fr;
    }

    .main-container {
      grid-template-columns: 1fr;
    }

    .sidebar-left,
    .sidebar-right {
      display: none;
    }
  }
</style>
