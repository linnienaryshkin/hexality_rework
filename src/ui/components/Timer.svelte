<script lang="ts">
  import { onDestroy } from "svelte";

  export let timeRemaining: number = 60;
  export let currentPlayer: 0 | 1 = 1;
  export let turnNumber: number = 1;
  export let onTimeOut: () => void = () => {};

  let interval: ReturnType<typeof setInterval> | null = null;

  $: if (timeRemaining <= 0 && interval) {
    clearInterval(interval);
    onTimeOut();
  }

  onDestroy(() => {
    if (interval) clearInterval(interval);
  });

  function formatTime(seconds: number): string {
    return `${seconds.toString().padStart(2, "0")}s`;
  }

  $: isUrgent = timeRemaining <= 10;
  $: arcOffset = (1 - timeRemaining / 60) * 125.6; // 2π * 20 (radius)
</script>

<div class="timer" class:urgent={isUrgent}>
  <div class="time-display">
    <svg width="80" height="80" viewBox="0 0 80 80">
      <!-- Background circle -->
      <circle cx="40" cy="40" r="20" fill="none" stroke="#3a2810" stroke-width="2" />

      <!-- Time arc -->
      <circle
        cx="40"
        cy="40"
        r="20"
        fill="none"
        stroke="#f5c842"
        stroke-width="2"
        stroke-dasharray="125.6"
        stroke-dashoffset={arcOffset}
        class="time-arc"
      />

      <!-- Time text -->
      <text
        x="40"
        y="45"
        text-anchor="middle"
        font-size="16"
        font-weight="bold"
        fill="#f5c842"
        class="time-text"
      >
        {formatTime(timeRemaining)}
      </text>
    </svg>
  </div>

  <div class="info">
    <div class="current-player">Player {currentPlayer + 1}'s Turn</div>
    <div class="turn-count">Turn {turnNumber}</div>
  </div>
</div>

<style>
  .timer {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 12px;
    background: linear-gradient(160deg, rgba(26, 12, 4, 0.9) 0%, rgba(19, 8, 0, 0.9) 100%);
    border: 1px solid #2e1a08;
    border-radius: 8px;
  }

  .timer.urgent {
    background: linear-gradient(160deg, rgba(26, 12, 4, 0.95) 0%, rgba(19, 8, 0, 0.95) 100%);
    border-color: #ff4422;
  }

  .time-display {
    position: relative;
  }

  .time-arc {
    transition: stroke-dashoffset 0.1s linear;
  }

  .timer.urgent .time-arc {
    stroke: #ff5533;
    filter: drop-shadow(0 0 4px #ff5533);
  }

  .time-text {
    transition: fill 0.2s;
  }

  .timer.urgent .time-text {
    fill: #ff8c42;
    animation: pulse 0.4s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.6;
    }
  }

  .info {
    text-align: center;
    font-size: 0.75rem;
    color: #8a7a60;
  }

  .current-player {
    font-weight: bold;
    color: #c8b888;
  }

  .turn-count {
    font-size: 0.65rem;
    color: #5a4a30;
  }
</style>
