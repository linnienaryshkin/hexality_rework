import { Hex, toPixel, key, equals } from "../engine/hex";
import { GameState } from "../engine/state";
import { boardHexes, LegalMove } from "../engine/game";
import { PieceType, PlayerId } from "../engine/pieces";

const HEX_SIZE = 36;

const COLORS = {
  hex: {
    default: "#2c1e0f",
    hover: "#3a2a14",
    selected: "#5c3a0a",
    legalMove: "#1a3a1a",
    legalAttack: "#4a1010",
    stone: "#1a1a1a",
    swamp: "#1a2e1a",
  },
  stroke: {
    default: "#6b4c2a",
    selected: "#f5c842",
    legalMove: "#4caf50",
    legalAttack: "#e53935",
    stone: "#444444",
    swamp: "#2d5a2d",
  },
  pieceStroke: {
    0: "#9c6fff",
    1: "#ff9c3a",
  } as Record<PlayerId, string>,
  energy: "#f5c842",
  dim: "#8a7a6a",
};

const PIECE_EMOJI: Record<PieceType, string> = {
  pawn: "⚔️",
  scout: "🐴",
  warden: "🏹",
  king: "👑",
};

// Owner indicator dot colors
const OWNER_DOT: Record<PlayerId, string> = {
  0: "#9c6fff",
  1: "#ff9c3a",
};

export interface RenderOptions {
  selected: Hex | null;
  legalMoves: LegalMove[];
  hoveredHex: Hex | null;
}

let hexLayer: SVGGElement | null = null;
let pieceLayer: SVGGElement | null = null;
let ghostLayer: SVGGElement | null = null;
const pieceEls = new Map<string, SVGGElement>();

export function renderBoard(
  svg: SVGSVGElement,
  state: GameState,
  opts: RenderOptions,
  prevState?: GameState
): void {
  const hexes = boardHexes();
  const pixels = hexes.map((h) => toPixel(h, HEX_SIZE));
  const minX = Math.min(...pixels.map((p) => p.x));
  const maxX = Math.max(...pixels.map((p) => p.x));
  const minY = Math.min(...pixels.map((p) => p.y));
  const maxY = Math.max(...pixels.map((p) => p.y));
  const pad = HEX_SIZE * 1.5;
  const W = maxX - minX + pad * 2;
  const H = maxY - minY + pad * 2;
  const ox = -minX + pad;
  const oy = -minY + pad;

  if (!hexLayer) {
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("width", "100%");
    svg.setAttribute("style", "max-width: 600px; display: block; margin: 0 auto;");
    svg.dataset["ox"] = String(ox);
    svg.dataset["oy"] = String(oy);

    hexLayer = createSVGEl("g");
    pieceLayer = createSVGEl("g");
    ghostLayer = createSVGEl("g");
    ghostLayer.setAttribute("pointer-events", "none");
    svg.appendChild(hexLayer);
    svg.appendChild(pieceLayer);
    svg.appendChild(ghostLayer);

    for (const h of hexes) {
      const { x, y } = toPixel(h, HEX_SIZE);
      const g = createSVGEl("g");
      g.setAttribute("data-hex", key(h));
      g.style.cursor = "pointer";

      const poly = createHexPoly(x + ox, y + oy, HEX_SIZE - 2);
      g.appendChild(poly);

      // Stone decoration
      if (state.stones.has(key(h))) {
        const t = createSVGEl("text");
        t.setAttribute("x", String(x + ox));
        t.setAttribute("y", String(y + oy + HEX_SIZE * 0.38));
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-size", String(HEX_SIZE * 0.7));
        t.setAttribute("pointer-events", "none");
        t.textContent = "🪨";
        g.appendChild(t);
      }

      // Swamp decoration
      if (state.swamps.has(key(h))) {
        const t = createSVGEl("text");
        t.setAttribute("x", String(x + ox));
        t.setAttribute("y", String(y + oy + HEX_SIZE * 0.38));
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-size", String(HEX_SIZE * 0.7));
        t.setAttribute("pointer-events", "none");
        t.textContent = "🌿";
        g.appendChild(t);
      }

      hexLayer.appendChild(g);
    }
  }

  const legalMoveKeys = new Set(
    opts.legalMoves.filter((m) => m.kind === "move").map((m) => key(m.to))
  );
  const legalAttackKeys = new Set(
    opts.legalMoves.filter((m) => m.kind === "attack").map((m) => key(m.to))
  );

  // Update hex highlights
  for (const g of Array.from(hexLayer!.children) as SVGGElement[]) {
    const hKey = g.getAttribute("data-hex")!;
    const [q, r] = hKey.split(",").map(Number);
    const h = { q, r };
    const poly = g.children[0] as SVGPolygonElement;
    const isStone = state.stones.has(hKey);

    const isSwamp = state.swamps.has(hKey);
    const isSelected = !isStone && opts.selected !== null && equals(h, opts.selected);
    const isLegalMove = !isStone && legalMoveKeys.has(hKey);
    const isLegalAttack = !isStone && legalAttackKeys.has(hKey);
    const isHovered = !isStone && opts.hoveredHex !== null && equals(h, opts.hoveredHex);

    let fill = isStone ? COLORS.hex.stone : isSwamp ? COLORS.hex.swamp : COLORS.hex.default;
    let stroke = isStone
      ? COLORS.stroke.stone
      : isSwamp
        ? COLORS.stroke.swamp
        : COLORS.stroke.default;
    let strokeWidth = "1";

    if (isLegalMove) {
      fill = COLORS.hex.legalMove;
      stroke = COLORS.stroke.legalMove;
      strokeWidth = "2";
    }
    if (isLegalAttack) {
      fill = COLORS.hex.legalAttack;
      stroke = COLORS.stroke.legalAttack;
      strokeWidth = "2";
    }
    if (isSelected) {
      fill = COLORS.hex.selected;
      stroke = COLORS.stroke.selected;
      strokeWidth = "2.5";
    }
    if (isHovered && !isSelected) {
      fill = COLORS.hex.hover;
    }

    poly.setAttribute("fill", fill);
    poly.setAttribute("stroke", stroke);
    poly.setAttribute("stroke-width", strokeWidth);
  }

  // Reconcile piece layer
  const seenIds = new Set<string>();

  for (const [hKey, piece] of state.board) {
    const [q, r] = hKey.split(",").map(Number);
    const { x, y } = toPixel({ q, r }, HEX_SIZE);
    const cx = x + ox;
    const cy = y + oy;
    seenIds.add(piece.id);

    const timesUsed = state.usedThisTurn.get(piece.id) ?? 0;

    if (pieceEls.has(piece.id)) {
      const g = pieceEls.get(piece.id)!;
      const prev = g.getAttribute("data-hex");
      if (prev !== hKey) {
        const attackFlash = prevState
          ? [...prevState.board.entries()].some(([k, p]) => k === hKey && p.id !== piece.id)
          : false;
        if (attackFlash) flashAttack(g);
        animateMove(g, cx, cy);
        g.setAttribute("data-hex", hKey);
      }
      updateUsedBadge(g, timesUsed);
    } else {
      const g = buildPieceEl(piece.type, piece.owner, piece.id, hKey, cx, cy, timesUsed);
      pieceLayer!.appendChild(g);
      pieceEls.set(piece.id, g);
    }
  }

  for (const [id, g] of pieceEls) {
    if (!seenIds.has(id)) {
      flashDeath(g, () => {
        g.remove();
        pieceEls.delete(id);
      });
    }
  }

  // Ghost preview: show selected piece at hovered legal-move destination
  ghostLayer!.innerHTML = "";
  if (opts.selected && opts.hoveredHex) {
    const hovKey = key(opts.hoveredHex);
    const isLegalMoveDest = legalMoveKeys.has(hovKey);
    const selectedPiece = state.board.get(key(opts.selected));
    if (isLegalMoveDest && selectedPiece) {
      const { x, y } = toPixel(opts.hoveredHex, HEX_SIZE);
      const g = buildPieceEl(
        selectedPiece.type,
        selectedPiece.owner,
        "__ghost__",
        hovKey,
        x + ox,
        y + oy,
        0
      );
      g.style.opacity = "0.45";
      ghostLayer!.appendChild(g);
    }
  }
}

// --- Exhaustion badge: one 😩 per extra use this turn ---

function updateUsedBadge(g: SVGGElement, timesUsed: number) {
  let badge = g.querySelector("[data-badge]") as SVGTextElement | null;
  if (timesUsed === 0) {
    badge?.remove();
    return;
  }
  if (!badge) {
    badge = createSVGEl("text") as SVGTextElement;
    badge.setAttribute("data-badge", "1");
    badge.setAttribute("x", String(HEX_SIZE * 0.5));
    badge.setAttribute("y", String(-HEX_SIZE * 0.28));
    badge.setAttribute("text-anchor", "middle");
    badge.setAttribute("font-size", "10");
    g.appendChild(badge);
  }
  badge.textContent = "😩".repeat(timesUsed);
}

// --- Animation helpers ---

function animateMove(g: SVGGElement, toCx: number, toCy: number) {
  const cur = getCurrentTranslate(g);
  g.style.transition = "none";
  g.setAttribute("transform", `translate(${cur.x},${cur.y})`);
  g.getBoundingClientRect();
  g.style.transition = "transform 200ms ease-out";
  g.setAttribute("transform", `translate(${toCx},${toCy})`);
}

function flashAttack(g: SVGGElement) {
  const emoji = g.querySelector("text:not([data-badge])") as SVGTextElement | null;
  if (!emoji) return;
  const orig = emoji.getAttribute("fill") ?? "";
  emoji.setAttribute("fill", "#ff4444");
  setTimeout(() => emoji.setAttribute("fill", orig), 150);
}

function flashDeath(g: SVGGElement, onDone: () => void) {
  // Phase 1: flash red + scale up
  const emoji = g.querySelector("text:not([data-badge])") as SVGTextElement | null;
  if (emoji) emoji.setAttribute("fill", "#ff2222");
  g.style.transition = "transform 120ms ease-out";
  const cur = getCurrentTranslate(g);
  g.setAttribute("transform", `translate(${cur.x},${cur.y}) scale(1.4)`);

  // Phase 2: fade + shrink
  setTimeout(() => {
    g.style.transition = "opacity 180ms ease-in, transform 180ms ease-in";
    g.style.opacity = "0";
    g.setAttribute("transform", `translate(${cur.x},${cur.y}) scale(0.1)`);
    setTimeout(onDone, 200);
  }, 130);
}

function getCurrentTranslate(g: SVGGElement): { x: number; y: number } {
  const t = g.getAttribute("transform") ?? "translate(0,0)";
  const m = t.match(/translate\(([^,]+),([^)]+)\)/);
  return m ? { x: parseFloat(m[1]), y: parseFloat(m[2]) } : { x: 0, y: 0 };
}

// --- Element builders ---

function buildPieceEl(
  type: PieceType,
  owner: PlayerId,
  id: string,
  hKey: string,
  cx: number,
  cy: number,
  timesUsed: number
): SVGGElement {
  const g = createSVGEl("g");
  g.setAttribute("data-piece", id);
  g.setAttribute("data-hex", hKey);
  g.setAttribute("transform", `translate(${cx},${cy})`);
  g.style.cursor = "pointer";

  // Main emoji — fills most of the hex
  const emoji = createSVGEl("text");
  emoji.setAttribute("x", "0");
  emoji.setAttribute("y", String(HEX_SIZE * 0.42));
  emoji.setAttribute("text-anchor", "middle");
  emoji.setAttribute("font-size", String(HEX_SIZE * 0.95));
  emoji.setAttribute("pointer-events", "none");
  (emoji.style as CSSStyleDeclaration).userSelect = "none";
  emoji.textContent = PIECE_EMOJI[type];
  g.appendChild(emoji);

  // Small owner dot — bottom-right corner
  const dot = createSVGEl("circle");
  dot.setAttribute("cx", String(HEX_SIZE * 0.36));
  dot.setAttribute("cy", String(HEX_SIZE * 0.36));
  dot.setAttribute("r", "4");
  dot.setAttribute("fill", OWNER_DOT[owner]);
  dot.setAttribute("stroke", "#1a0e05");
  dot.setAttribute("stroke-width", "1");
  g.appendChild(dot);

  if (timesUsed > 0) updateUsedBadge(g, timesUsed);

  return g;
}

function createHexPoly(cx: number, cy: number, size: number): SVGPolygonElement {
  const poly = createSVGEl("polygon") as SVGPolygonElement;
  const points: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    points.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  poly.setAttribute("points", points.join(" "));
  return poly;
}

function createSVGEl<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K] {
  return document.createElementNS("http://www.w3.org/2000/svg", tag);
}

export function renderHUD(
  container: HTMLElement,
  state: GameState,
  countdown: number | null
): void {
  const p = state.currentPlayer;
  const energy = state.energy[p];
  const maxEnergy = state.maxEnergy[p];
  const playerLabel = p === 0 ? "⚜️ Kingdom" : "☠️ Dominion";
  const color = COLORS.pieceStroke[p];
  const MAX_MANA = 10;
  const mana =
    "🔵".repeat(energy) +
    "⚫".repeat(maxEnergy - energy) +
    `<span style="opacity:0.25">${"🔵".repeat(MAX_MANA - maxEnergy)}</span>`;
  const timerPart =
    countdown !== null
      ? `&nbsp;·&nbsp;<span style="color:#ff6b35; font-style:italic;">⏳ ${countdown}s</span>`
      : `&nbsp;·&nbsp;<span style="color:#4a3a2a;">⏳ 3s</span>`;

  container.innerHTML = `
    <span style="color:${color}; font-weight:bold">${playerLabel}</span>
    &nbsp;·&nbsp;
    <span style="color:${COLORS.energy}" title="${energy}/${maxEnergy} mana">✨ ${mana}</span>
    &nbsp;·&nbsp;
    <span style="color:${COLORS.dim}">Round ${state.turn + 1}</span>
    ${timerPart}
  `;
}

export function resetBoardCache(): void {
  hexLayer = null;
  pieceLayer = null;
  ghostLayer = null;
  pieceEls.clear();
}
