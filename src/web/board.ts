import { Hex, toPixel, key, equals } from "../engine/hex";
import {
  ACTIONS,
  CROWN,
  DEFAULT_CONFIG,
  PLAYER_ACTORS,
  TRAMPOLINE_LANDING_KEYS,
  TRAMPOLINE_PAIRS,
  act,
  boardHexes,
  manaAt,
  pieceAt,
  write,
} from "../engine/game";
import type { LegalAction } from "../engine/game";
import type { ActorId, Board, GameConfig } from "../engine/model";
import type { Frame } from "./playback";
import { PIECE_DEFS } from "../engine/pieces";
import type { PieceType } from "../engine/pieces";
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
    [PLAYER_ACTORS[0]]: "#9c6fff",
    [PLAYER_ACTORS[1]]: "#ff9c3a",
  } as Record<ActorId, string>,
};

const OWNER_DOT: Record<ActorId, string> = {
  [PLAYER_ACTORS[0]]: "#9c6fff",
  [PLAYER_ACTORS[1]]: "#ff9c3a",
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

/**
 * Draws `state`. When `frame` is given, `state` is the board right after that Action and
 * the matching animation plays (walk, trampoline jump, death, fade-in). Without a frame
 * (hover, selection, first paint) pieces are only reconciled, not animated.
 */
export function renderBoard(
  svg: SVGSVGElement,
  board: Board,
  opts: RenderOptions,
  frame?: Frame,
  config: GameConfig = DEFAULT_CONFIG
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
      if (board.hexes[key(h)]?.type === "stone") {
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
    const [q, r] = hKey.split(",").map(Number);
    const hasMana = manaAt(board, { q, r }) !== undefined;

    if (hasMana && !manaEl) {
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
      if (frame?.entry.action.id === "pieceSpawn" && frame.entry.action.piece.type === "mana") {
        fadeIn(t);
      }
    } else if (!hasMana && manaEl) {
      if (frame?.entry.action.id === "manaCollect") fadeOut(manaEl);
      else manaEl.remove();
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
    const isStone = board.hexes[hKey]?.type === "stone";
    const isCrown = equals(h, CROWN);
    const isManaPickup = manaAt(board, h) !== undefined;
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

  for (const piece of Object.values(board.pieces)) {
    if (piece.type === "mana") continue;
    const hKey = key(piece.hex);
    const { x, y } = toPixel(piece.hex, HEX_SIZE);
    const cx = x + ox;
    const cy = y + oy;
    seenIds.add(piece.id);

    const timesUsed = piece.exhausted;

    const existing = pieceEls.get(piece.id);
    if (existing) {
      if (existing.getAttribute("data-hex") !== hKey) {
        const jumped = frame?.entry.action.id === "jump" && frame.entry.action.pieceId === piece.id;
        if (jumped) animateJump(existing, cx, cy);
        else animateWalk(existing, cx, cy);
        existing.setAttribute("data-hex", hKey);
      }
      updateUsedBadge(existing, timesUsed);
    } else {
      const g = buildPieceEl(piece.type, piece.owner, piece.id, hKey, cx, cy, timesUsed);
      pieceLayer!.appendChild(g);
      pieceEls.set(piece.id, g);
      if (frame?.entry.action.id === "pieceSpawn") fadeIn(g);
    }
  }

  for (const [id, g] of pieceEls) {
    if (seenIds.has(id)) continue;
    pieceEls.delete(id);
    flashDeath(g, () => g.remove());
  }

  // Ghost preview
  ghostLayer!.innerHTML = "";
  if (opts.selected && opts.hoveredHex) {
    const hovKey = key(opts.hoveredHex);
    const isLegalActionDest = legalWalkKeys.has(hovKey);
    const selectedPiece = pieceAt(board, opts.selected);
    if (isLegalActionDest && selectedPiece && selectedPiece.type !== "mana") {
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

  // Forced-move outcome (where the target will flee / be pulled, and who dies)
  if (preview && (preview.actionId === "scare" || preview.actionId === "pull")) {
    drawForcedMovePreview(board, preview, ox, oy, config);
  }

  // Action label (name + mana cost) over the hex a click would act on
  if (preview) {
    const { x, y } = toPixel(preview.to, HEX_SIZE);
    ghostLayer!.appendChild(buildActionLabel(preview, x + ox, y + oy));
  }
}

/**
 * Dry-runs the previewed action and diffs the boards: every other piece that would
 * end up on a different hex gets a translucent copy + an arrow, every piece that
 * would die gets a red cross. Reflects crushes and trampoline chains exactly,
 * because it uses the real engine.
 */
function drawForcedMovePreview(
  board: Board,
  action: LegalAction,
  ox: number,
  oy: number,
  config: GameConfig
) {
  const by = board.actorTurn ?? PLAYER_ACTORS[0];
  const res = write(
    board,
    { by, action: act(action.actionId, action.from, action.to) },
    { config, now: 0, rng: () => 0.99 }
  );
  const after = res?.board ?? board;

  const casterId = pieceAt(board, action.from)?.id;
  const center = (hKey: string) => {
    const [q, r] = hKey.split(",").map(Number);
    const { x, y } = toPixel({ q, r }, HEX_SIZE);
    return { x: x + ox, y: y + oy };
  };

  for (const piece of Object.values(board.pieces)) {
    if (piece.type === "mana" || piece.id === casterId) continue;
    const fromKey = key(piece.hex);
    const afterPiece = after.pieces[piece.id];
    const color = PREVIEW_STROKE[action.overlay];

    if (!afterPiece) {
      const c = center(fromKey);
      ghostLayer!.appendChild(buildCross(c.x, c.y));
    } else {
      const toKey = key(afterPiece.hex);
      if (toKey !== fromKey) {
        const a = center(fromKey);
        const b = center(toKey);
        ghostLayer!.appendChild(buildArrow(a.x, a.y, b.x, b.y, color));
        const g = buildPieceEl(piece.type, piece.owner, "__flee__", toKey, b.x, b.y, 0);
        g.style.opacity = "0.55";
        ghostLayer!.appendChild(g);
      }
    }
  }
}

function buildArrow(x1: number, y1: number, x2: number, y2: number, color: string): SVGGElement {
  const g = createSVGEl("g");
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len === 0) return g;
  const ux = dx / len;
  const uy = dy / len;
  // Stop short of the destination so the arrowhead sits on the hex edge
  const inset = HEX_SIZE * 0.55;
  const ex = x2 - ux * inset;
  const ey = y2 - uy * inset;

  const line = createSVGEl("line");
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(ex));
  line.setAttribute("y2", String(ey));
  line.setAttribute("stroke", color);
  line.setAttribute("stroke-width", "3");
  line.setAttribute("stroke-linecap", "round");
  line.setAttribute("stroke-dasharray", "5 4");
  g.appendChild(line);

  const head = HEX_SIZE * 0.3;
  const px = -uy;
  const py = ux;
  const tri = createSVGEl("polygon");
  tri.setAttribute(
    "points",
    [
      `${ex + ux * head},${ey + uy * head}`,
      `${ex + px * head * 0.6},${ey + py * head * 0.6}`,
      `${ex - px * head * 0.6},${ey - py * head * 0.6}`,
    ].join(" ")
  );
  tri.setAttribute("fill", color);
  g.appendChild(tri);
  return g;
}

function buildCross(cx: number, cy: number): SVGGElement {
  const g = createSVGEl("g");
  const d = HEX_SIZE * 0.45;
  for (const [x1, y1, x2, y2] of [
    [-d, -d, d, d],
    [-d, d, d, -d],
  ]) {
    const l = createSVGEl("line");
    l.setAttribute("x1", String(cx + x1));
    l.setAttribute("y1", String(cy + y1));
    l.setAttribute("x2", String(cx + x2));
    l.setAttribute("y2", String(cy + y2));
    l.setAttribute("stroke", "#ff3b3b");
    l.setAttribute("stroke-width", "4");
    l.setAttribute("stroke-linecap", "round");
    g.appendChild(l);
  }
  return g;
}

function buildActionLabel(action: LegalAction, cx: number, cy: number): SVGGElement {
  const label = `${ACTIONS[action.actionId].label} · ${action.cost}`;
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

/** A piece vanishes into the trampoline and pops out at the landing hex. */
function animateJump(g: SVGGElement, toCx: number, toCy: number) {
  const cur = getCurrentTranslate(g);
  g.style.transition = "transform 110ms ease-in";
  g.setAttribute("transform", `translate(${cur.x},${cur.y}) scale(0.1)`);
  setTimeout(() => {
    g.style.transition = "none";
    g.setAttribute("transform", `translate(${toCx},${toCy}) scale(0.1)`);
    g.getBoundingClientRect();
    g.style.transition = "transform 150ms ease-out";
    g.setAttribute("transform", `translate(${toCx},${toCy})`);
  }, 120);
}

function fadeIn(el: SVGElement) {
  el.style.opacity = "0";
  el.getBoundingClientRect();
  el.style.transition = "opacity 220ms ease-out";
  el.style.opacity = "1";
}

function fadeOut(el: SVGElement) {
  el.style.transition = "opacity 220ms ease-in";
  el.style.opacity = "0";
  setTimeout(() => el.remove(), 230);
}

function flashDeath(g: SVGGElement, onDone: () => void) {
  const emoji = g.querySelector("text:not([data-badge])") as SVGTextElement | null;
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
  owner: ActorId,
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
  emoji.textContent = PIECE_DEFS[type].icon;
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
