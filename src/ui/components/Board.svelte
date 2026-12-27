<script lang="ts">
  import { onMount } from "svelte";
  import type { Board } from "@engine";
  import { calculateHexPosition, getHexVertices, formatHexKey, type HexLayout } from "../rendering/board";
  import { setupClickHandler, setupTouchHandler } from "../input/clicks";

  export let boardState: Board | null = null;
  export let selectedPieceId: string | null = null;
  export let hoverHex: string | null = null;
  export let legalTargets: Set<string> = new Set();

  export let onHexClick: (hex: string) => void = () => {};
  export let onHexHover: (hex: string | null) => void = () => {};

  let svgElement: SVGSVGElement;
  const layout: HexLayout = {
    size: 30,
    originX: 400,
    originY: 300,
  };

  onMount(() => {
    if (!svgElement) return;

    const cleanup1 = setupClickHandler(svgElement, layout, {
      onHexClick,
      onHexHover,
    });

    const cleanup2 = setupTouchHandler(svgElement, layout, {
      onHexClick,
      onHexHover,
    });

    return () => {
      cleanup1();
      cleanup2();
    };
  });

  function renderHex(q: number, r: number) {
    const pos = calculateHexPosition(q, r, layout);
    const vertices = getHexVertices(pos.x, pos.y, layout.size);
    const pointsStr = vertices.map((v) => `${v[0]},${v[1]}`).join(" ");
    const hexKey = formatHexKey(q, r);
    const isHovered = hoverHex === hexKey;
    const isLegalTarget = legalTargets.has(hexKey);

    return {
      points: pointsStr,
      x: pos.x,
      y: pos.y,
      hexKey,
      isHovered,
      isLegalTarget,
    };
  }

  // Board bounds for hex iteration (radius 4)
  const board = Array.from({ length: 9 }, (_, q) => {
    const start = Math.max(-4, -4 - q);
    const end = Math.min(4, 4 - q);
    return Array.from({ length: end - start + 1 }, (_, i) => ({ q: q - 4, r: start + i }));
  }).flat();
</script>

<svg bind:this={svgElement} class="board" viewBox="0 0 800 600">
  <defs>
    <filter id="glow">
      <feGaussianBlur stdDeviation="2" result="coloredBlur" />
      <feMerge>
        <feMergeNode in="coloredBlur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>

  <!-- Hex grid background -->
  <g class="hex-layer">
    {#each board as hex (formatHexKey(hex.q, hex.r))}
      {@const rendered = renderHex(hex.q, hex.r)}
      <polygon
        points={rendered.points}
        class="hex"
        class:hovered={rendered.isHovered}
        class:legal-target={rendered.isLegalTarget}
        data-hex={rendered.hexKey}
      />
    {/each}
  </g>

  <!-- Pieces layer -->
  <g class="pieces-layer">
    {#if boardState}
      {#each boardState.pieces as [hexKey, piece] (piece.id)}
        <circle
          cx={calculateHexPosition(parseInt(hexKey.split(",")[0]), parseInt(hexKey.split(",")[1]), layout).x}
          cy={calculateHexPosition(parseInt(hexKey.split(",")[0]), parseInt(hexKey.split(",")[1]), layout).y}
          r="12"
          class="piece"
          class:selected={selectedPieceId === piece.id}
          data-piece-id={piece.id}
        />
      {/each}
    {/if}
  </g>
</svg>

<style>
  .board {
    width: 100%;
    height: 100%;
    background: linear-gradient(135deg, #1a0d03 0%, #0a0500 100%);
  }

  .hex-layer {
    pointer-events: all;
  }

  .hex {
    fill: #2a1a0a;
    stroke: #3a2810;
    stroke-width: 1;
    transition: all 0.1s;
    cursor: pointer;
  }

  .hex:hover {
    fill: #3a2810;
    stroke: #5a3810;
  }

  .hex.hovered {
    fill: #4a3010;
    stroke: #6a4820;
  }

  .hex.legal-target {
    fill: #2a4a1a;
    stroke: #4a7a2a;
  }

  .pieces-layer {
    pointer-events: none;
  }

  .piece {
    fill: #f5c842;
    stroke: #c8b888;
    stroke-width: 1;
    transition: all 0.2s;
  }

  .piece.selected {
    fill: #ff8c42;
    stroke: #ff6020;
    filter: drop-shadow(0 0 6px #ff602080);
  }
</style>
