<script lang="ts">
  export let player: 0 | 1;
  export let current: number;
  export let max: number;
  export let exhaustion: number = 0;

  function getPips() {
    const pips = [];
    for (let i = 0; i < max; i++) {
      pips.push({
        filled: i < current,
        future: i >= current && i < max,
        id: i,
      });
    }
    return pips;
  }

  const pips = getPips();
</script>

<div class="mana-bar" data-player={player}>
  <div class="mana-info">
    <span class="label">Player {player + 1}</span>
    <span class="count">{current}/{max}</span>
  </div>

  <div class="pips">
    {#each pips as pip (pip.id)}
      <div
        class="pip"
        class:filled={pip.filled}
        class:future={pip.future}
      />
    {/each}
  </div>

  {#if exhaustion > 0}
    <div class="exhaustion">
      <span class="label">Exhaustion: {exhaustion}</span>
    </div>
  {/if}
</div>

<style>
  .mana-bar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 16px;
    background: linear-gradient(180deg, rgba(30, 14, 4, 0.9) 0%, rgba(18, 8, 0, 0.9) 100%);
    border-bottom: 1px solid #3a1c08;
    min-height: 48px;
  }

  .mana-bar[data-player="0"] {
    border-bottom: 1px solid #3a1c08;
  }

  .mana-info {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 100px;
  }

  .label {
    font-size: 0.75rem;
    text-transform: uppercase;
    color: #5a4820;
    letter-spacing: 0.08em;
  }

  .count {
    font-size: 0.9rem;
    font-weight: bold;
    color: #c8b888;
  }

  .pips {
    display: flex;
    gap: 4px;
  }

  .pip {
    width: 16px;
    height: 16px;
    border-radius: 3px;
    transition: background-color 0.2s;
  }

  .pip.filled {
    background: #f5c842;
  }

  .pip.future {
    background: #3a2810;
    opacity: 0.4;
  }

  .exhaustion {
    margin-left: auto;
    font-size: 0.75rem;
    color: #ff8c42;
  }
</style>
