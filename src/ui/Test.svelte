<script lang="ts">
  let count = 0;
</script>

<div>
  <p>Count: {count}</p>
  <button on:click={() => (count += 1)}>Increment</button>
</div>

<style>
  div {
    padding: 1rem;
  }
</style>
