import { Hex, toPixel, key, equals } from "../engine/hex";
import { GameState } from "../engine/state";
import {
  boardHexes,
  LegalAction,
  CROWN,
  TRAMPOLINE_PAIRS,
  TRAMPOLINE_LANDING_KEYS,
} from "../engine/game";
import { PieceType, PlayerId, PIECE_DEFS, ACTION_LABELS } from "../engine/pieces";
import { isGuarded, isLocked } from "../engine/state";
import { previewAction } from "./input";

const HEX_SIZE = 36;

const TRAMPOLINE_SOURCE_KEYS = new Set(TRAMPOLINE_PAIRS.map(([src]) => key(src)));

const COLORS = {
  hex: {
    default: "#2c1e0f",
    hover: "#3a2a14",
    selected: "#5c3a0a",
    legalAction: "#1a3a1a",
    legalAttack: "#4a1010",
    legalSupport: "#0a2a4a",
    legalHexType: "#3a3010",
    // Brighter fills for the hex the cursor is on, i.e. the action a click will trigger
    previewWalk: "#2a6a2a",
    previewAttack: "#8a1a1a",
    previewSupport: "#1a5a9a",
    previewHexType: "#6a5a18",
    stone: "#1a1a1a",
    crown: "#2e2000",
    manaPickup: "#0d1f2d",
    trampoline: "#2a1a00",
    trampolineLanding: "#1a1200",
  },
  stroke: {
    default: "#6b4c2a",
    selected: "#f5c842",
    legalAction: "#4caf50",
    legalAttack: "#e53935",
    legalSupport: "#42a5f5",
    legalHexType: "#c8a030",
    stone: "#444444",
    crown: "#f5c842",
    manaPickup: "#4a9af5",
    trampoline: "#f5a030",
    trampolineLanding: "#6a3808",
  },
  pieceStroke: {
    0: "#9c6fff",
    1: "#ff9c3a",
  } as Record<PlayerId, string>,
};

const OWNER_DOT: Record<PlayerId, string> = {
  0: "#9c6fff",
  1: "#ff9c3a",
};

export interface RenderOptions {
  selected: Hex | null;
  legalActions: LegalAction[];
  hoveredHex: Hex | null;
  swapFirstTarget?: Hex | null;
}

const PREVIEW_FILL: Record<LegalAction["overlay"], string> = {
  walk: COLORS.hex.previewWalk,
  attack: COLORS.hex.previewAttack,
  support: COLORS.hex.previewSupport,
  hextype: COLORS.hex.previewHexType,
};

const PREVIEW_STROKE: Record<LegalAction["overlay"], string> = {
  walk: COLORS.stroke.legalAction,
  attack: COLORS.stroke.legalAttack,
  support: COLORS.stroke.legalSupport,
  hextype: COLORS.stroke.legalHexType,
};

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

      // Crown marker
      if (equals(h, CROWN)) {
        const t = createSVGEl("text");
        t.setAttribute("x", String(x + ox));
        t.setAttribute("y", String(y + oy + HEX_SIZE * 0.38));
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-size", String(HEX_SIZE * 0.85));
        t.setAttribute("pointer-events", "none");
        t.setAttribute("opacity", "0.5");
        t.textContent = "👑";
        g.appendChild(t);
      }

      // Trampoline launch decoration
      if (TRAMPOLINE_SOURCE_KEYS.has(key(h))) {
        const t = createSVGEl("text");
        t.setAttribute("x", String(x + ox));
        t.setAttribute("y", String(y + oy + HEX_SIZE * 0.38));
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("font-size", String(HEX_SIZE * 0.65));
        t.setAttribute("pointer-events", "none");
        t.textContent = "☄️";
        g.appendChild(t);
      }

      hexLayer.appendChild(g);
    }
  }

  // Update mana pickup decoration
  for (const g of Array.from(hexLayer!.children) as SVGGElement[]) {
    const hKey = g.getAttribute("data-hex")!;
    const manaEl = g.querySelector("[data-mana-pickup]") as SVGTextElement | null;
    const hasMana = state.manaPickup === hKey;

    if (hasMana && !manaEl) {
      const [q, r] = hKey.split(",").map(Number);
      const { x, y } = toPixel({ q, r }, HEX_SIZE);
      const t = createSVGEl("text");
      t.setAttribute("x", String(x + ox));
      t.setAttribute("y", String(y + oy + HEX_SIZE * 0.38));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("font-size", String(HEX_SIZE * 0.7));
      t.setAttribute("pointer-events", "none");
      t.setAttribute("data-mana-pickup", "1");
      t.textContent = "🔷";
      g.appendChild(t);
    } else if (!hasMana && manaEl) {
      manaEl.remove();
    }
  }

  const legalWalkKeys = new Set(
    opts.legalActions.filter((m) => m.overlay === "walk").map((m) => key(m.to))
  );
  const legalAttackKeys = new Set(
    opts.legalActions.filter((m) => m.overlay === "attack").map((m) => key(m.to))
  );
  const legalSupportKeys = new Set(
    opts.legalActions.filter((m) => m.overlay === "support").map((m) => key(m.to))
  );
  const legalHexTypeKeys = new Set(
    opts.legalActions.filter((m) => m.overlay === "hextype").map((m) => key(m.to))
  );

  const preview = previewAction(opts);

  // Update hex highlights
  for (const g of Array.from(hexLayer!.children) as SVGGElement[]) {
    const hKey = g.getAttribute("data-hex")!;
    const [q, r] = hKey.split(",").map(Number);
    const h = { q, r };
    const poly = g.children[0] as SVGPolygonElement;
    const isStone = state.stones.has(hKey);
    const isCrown = equals(h, CROWN);
    const isManaPickup = state.manaPickup === hKey;
    const isTrampoline = TRAMPOLINE_SOURCE_KEYS.has(hKey);
    const isTrampolineLanding = TRAMPOLINE_LANDING_KEYS.has(hKey);
    const isSelected = !isStone && opts.selected !== null && equals(h, opts.selected);
    const isLegalWalk = !isStone && legalWalkKeys.has(hKey);
    const isLegalAttack = legalAttackKeys.has(hKey);
    const isLegalSupport = legalSupportKeys.has(hKey);
    const isLegalHexType = legalHexTypeKeys.has(hKey);
    const isHovered = !isStone && opts.hoveredHex !== null && equals(h, opts.hoveredHex);

    let fill = isStone
      ? COLORS.hex.stone
      : isCrown
        ? COLORS.hex.crown
        : isManaPickup
          ? COLORS.hex.manaPickup
          : isTrampoline
            ? COLORS.hex.trampoline
            : isTrampolineLanding
              ? COLORS.hex.trampolineLanding
              : COLORS.hex.default;
    let stroke = isStone
      ? COLORS.stroke.stone
      : isCrown
        ? COLORS.stroke.crown
        : isManaPickup
          ? COLORS.stroke.manaPickup
          : isTrampoline
            ? COLORS.stroke.trampoline
            : isTrampolineLanding
              ? COLORS.stroke.trampolineLanding
              : COLORS.stroke.default;
    let strokeWidth = isCrown ? "2" : "1";

    if (isLegalWalk) {
      fill = COLORS.hex.legalAction;
      stroke = COLORS.stroke.legalAction;
      strokeWidth = "2";
    }
    if (isLegalAttack) {
      fill = COLORS.hex.legalAttack;
      stroke = COLORS.stroke.legalAttack;
      strokeWidth = "2";
    }
    if (isLegalSupport) {
      fill = COLORS.hex.legalSupport;
      stroke = COLORS.stroke.legalSupport;
      strokeWidth = "2";
    }
    if (isLegalHexType) {
      fill = COLORS.hex.legalHexType;
      stroke = COLORS.stroke.legalHexType;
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
    // The hex a click would act on: tint by action type so the outcome is obvious before clicking
    if (preview && !isSelected && equals(h, preview.to)) {
      fill = PREVIEW_FILL[preview.overlay];
      stroke = PREVIEW_STROKE[preview.overlay];
      strokeWidth = "3";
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

    let timesUsed = 0;
    for (const [k, v] of state.exhaustion) {
      if (k.startsWith(piece.id + ":")) timesUsed += v;
    }

    if (pieceEls.has(piece.id)) {
      const g = pieceEls.get(piece.id)!;
      const prev = g.getAttribute("data-hex");
      if (prev !== hKey) {
        const attackFlash = prevState
          ? [...prevState.board.entries()].some(([k, p]) => k === hKey && p.id !== piece.id)
          : false;
        if (attackFlash) flashAttack(g);
        animateWalk(g, cx, cy);
        g.setAttribute("data-hex", hKey);
      }
      updateUsedBadge(g, timesUsed);
      updateStatusBadge(g, state, piece);
    } else {
      const g = buildPieceEl(piece.type, piece.owner, piece.id, hKey, cx, cy, timesUsed);
      updateStatusBadge(g, state, piece);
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

  // Ghost preview
  ghostLayer!.innerHTML = "";
  if (opts.selected && opts.hoveredHex) {
    const hovKey = key(opts.hoveredHex);
    const isLegalActionDest = legalWalkKeys.has(hovKey);
    const selectedPiece = state.board.get(key(opts.selected));
    if (isLegalActionDest && selectedPiece) {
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

  // Action label (name + mana cost) over the hex a click would act on
  if (preview) {
    const { x, y } = toPixel(preview.to, HEX_SIZE);
    ghostLayer!.appendChild(buildActionLabel(preview, x + ox, y + oy));
  }
}

function buildActionLabel(action: LegalAction, cx: number, cy: number): SVGGElement {
  const label = `${ACTION_LABELS[action.actionId ?? "walk"]} · ${action.cost}`;
  const g = createSVGEl("g");
  const w = label.length * 6 + 12;
  const h = 16;
  const top = cy - HEX_SIZE * 0.95;

  const bg = createSVGEl("rect");
  bg.setAttribute("x", String(cx - w / 2));
  bg.setAttribute("y", String(top));
  bg.setAttribute("width", String(w));
  bg.setAttribute("height", String(h));
  bg.setAttribute("rx", "4");
  bg.setAttribute("fill", "#120a03");
  bg.setAttribute("fill-opacity", "0.92");
  bg.setAttribute("stroke", PREVIEW_STROKE[action.overlay]);
  bg.setAttribute("stroke-width", "1.5");
  g.appendChild(bg);

  const t = createSVGEl("text");
  t.setAttribute("x", String(cx));
  t.setAttribute("y", String(top + 11.5));
  t.setAttribute("text-anchor", "middle");
  t.setAttribute("font-size", "10");
  t.setAttribute("font-family", "Georgia, serif");
  t.setAttribute("font-weight", "bold");
  t.setAttribute("fill", PREVIEW_STROKE[action.overlay]);
  t.textContent = label;
  g.appendChild(t);

  return g;
}

// --- Status badges ---

function updateStatusBadge(g: SVGGElement, state: GameState, piece: { id: string }) {
  let badge = g.querySelector("[data-status]") as SVGTextElement | null;
  const guarded = isGuarded(state, piece.id);
  const locked = isLocked(state, piece.id);

  if (!guarded && !locked) {
    badge?.remove();
    return;
  }

  if (!badge) {
    badge = createSVGEl("text") as SVGTextElement;
    badge.setAttribute("data-status", "1");
    badge.setAttribute("x", String(-HEX_SIZE * 0.4));
    badge.setAttribute("y", String(-HEX_SIZE * 0.28));
    badge.setAttribute("text-anchor", "middle");
    badge.setAttribute("font-size", "10");
    g.appendChild(badge);
  }

  let text = "";
  if (guarded) text += "🛡";
  if (locked) text += "🔒";
  badge.textContent = text;
}

// --- Exhaustion badge ---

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

function animateWalk(g: SVGGElement, toCx: number, toCy: number) {
  const cur = getCurrentTranslate(g);
  g.style.transition = "none";
  g.setAttribute("transform", `translate(${cur.x},${cur.y})`);
  g.getBoundingClientRect();
  g.style.transition = "transform 200ms ease-out";
  g.setAttribute("transform", `translate(${toCx},${toCy})`);
}

function flashAttack(g: SVGGElement) {
  const emoji = g.querySelector(
    "text:not([data-badge]):not([data-status])"
  ) as SVGTextElement | null;
  if (!emoji) return;
  const orig = emoji.getAttribute("fill") ?? "";
  emoji.setAttribute("fill", "#ff4444");
  setTimeout(() => emoji.setAttribute("fill", orig), 150);
}

function flashDeath(g: SVGGElement, onDone: () => void) {
  const emoji = g.querySelector(
    "text:not([data-badge]):not([data-status])"
  ) as SVGTextElement | null;
  if (emoji) emoji.setAttribute("fill", "#ff2222");
  g.style.transition = "transform 120ms ease-out";
  const cur = getCurrentTranslate(g);
  g.setAttribute("transform", `translate(${cur.x},${cur.y}) scale(1.4)`);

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

  const emoji = createSVGEl("text");
  emoji.setAttribute("x", "0");
  emoji.setAttribute("y", String(HEX_SIZE * 0.42));
  emoji.setAttribute("text-anchor", "middle");
  emoji.setAttribute("font-size", String(HEX_SIZE * 0.95));
  emoji.setAttribute("pointer-events", "none");
  (emoji.style as CSSStyleDeclaration).userSelect = "none";
  emoji.textContent = PIECE_DEFS[type].emoji;
  g.appendChild(emoji);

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

export function resetBoardCache(): void {
  hexLayer = null;
  pieceLayer = null;
  ghostLayer = null;
  pieceEls.clear();
}
