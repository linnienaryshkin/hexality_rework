<script lang="ts">
  export let winner: 0 | 1 | null = null;
  export let reason: string = "";
  export let onReplay: () => void = () => {};
  export let onMenu: () => void = () => {};
</script>

{#if winner !== null}
  <div class="overlay">
    <div class="modal">
      <div class="modal-header">
        {#if winner === 0}
          👑 You Win!
        {:else}
          💀 You Lose
        {/if}
      </div>

      <div class="modal-content">
        <div class="reason">
          <span class="label">Reason:</span>
          <span class="text">{reason}</span>
        </div>
      </div>

      <div class="modal-actions">
        <button class="btn btn-replay" on:click={onReplay}>
          Replay
        </button>
        <button class="btn btn-menu" on:click={onMenu}>
          Menu
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(10, 5, 0, 0.88);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
  }

  .modal {
    background: linear-gradient(160deg, #1a0d03 0%, #120800 100%);
    border: 1px solid #2e1c08;
    border-radius: 10px;
    padding: 20px;
    width: 100%;
    max-width: 300px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .modal-header {
    font-size: 1.2rem;
    font-weight: bold;
    text-align: center;
    color: #f5c842;
  }

  .modal-content {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .reason {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .label {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #5a4820;
  }

  .text {
    font-size: 0.9rem;
    color: #c8b888;
  }

  .modal-actions {
    display: flex;
    gap: 8px;
  }

  .btn {
    flex: 1;
    padding: 10px;
    border: 1px solid #3a2010;
    border-radius: 5px;
    background: linear-gradient(180deg, #2e1a08 0%, #1e1005 100%);
    color: #c8b88a;
    font-size: 0.85rem;
    font-weight: bold;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn:hover {
    background: linear-gradient(180deg, #3a2410 0%, #28160a 100%);
    border-color: #6a4828;
    color: #f5c842;
  }

  .btn:active {
    transform: translateY(1px);
  }

  .btn-replay {
    border-color: #4a3018;
  }

  .btn-menu {
    border-color: #4a3018;
  }
</style>
