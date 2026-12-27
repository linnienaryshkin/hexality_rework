<script lang="ts">
  import { onMount } from "svelte";

  export let entries: Array<{
    id: string;
    text: string;
    player: 0 | 1 | null;
    isEvent: boolean;
  }> = [];

  let container: HTMLDivElement;

  onMount(() => {
    // Auto-scroll to bottom when new entries arrive
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  });

  $: if (container) {
    container.scrollTop = container.scrollHeight;
  }
</script>

<div class="action-log">
  <div class="log-header">Action Log</div>
  <div class="log-container" bind:this={container}>
    {#each entries as entry (entry.id)}
      <div
        class="log-entry"
        class:event={entry.isEvent}
        class:player-0={entry.player === 0}
        class:player-1={entry.player === 1}
      >
        {entry.text}
      </div>
    {/each}
    {#if entries.length === 0}
      <div class="log-empty">No actions yet</div>
    {/if}
  </div>
</div>

<style>
  .action-log {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: linear-gradient(160deg, rgba(26, 12, 4, 0.9) 0%, rgba(19, 8, 0, 0.9) 100%);
    border: 1px solid #2e1a08;
    border-radius: 8px;
    overflow: hidden;
  }

  .log-header {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #5a4820;
    padding: 8px;
    border-bottom: 1px solid #2e1a08;
  }

  .log-container {
    flex: 1;
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .log-entry {
    font-size: 0.7rem;
    line-height: 1.4;
    padding: 4px 6px;
    border-left: 2px solid transparent;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: #7a6a50;
    transition: background-color 0.1s;
  }

  .log-entry:hover {
    background-color: rgba(255, 200, 66, 0.05);
  }

  .log-entry.event {
    border-left-color: #c89830;
    color: #c89830;
    font-style: italic;
  }

  .log-entry.player-0 {
    border-left-color: #6030c0;
    color: #8a6aef;
  }

  .log-entry.player-1 {
    border-left-color: #b05010;
    color: #e07030;
  }

  .log-entry:last-child {
    color: #b09870;
  }

  .log-empty {
    color: #5a4a30;
    font-style: italic;
    text-align: center;
    padding: 20px 8px;
  }

  /* Scrollbar styling */
  .log-container::-webkit-scrollbar {
    width: 6px;
  }

  .log-container::-webkit-scrollbar-track {
    background: transparent;
  }

  .log-container::-webkit-scrollbar-thumb {
    background: #3a2810;
    border-radius: 3px;
  }

  .log-container::-webkit-scrollbar-thumb:hover {
    background: #5a3810;
  }
</style>
