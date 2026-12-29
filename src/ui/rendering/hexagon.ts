import { getHexVertices } from "./board";

export interface HexRenderConfig {
  size: number;
  strokeWidth: number;
  fill: string;
  stroke: string;
}

const DEFAULT_HEX_CONFIG: HexRenderConfig = {
  size: 30,
  strokeWidth: 1,
  fill: "#2a3a3a",
  stroke: "#4a5a5a",
};

export function createHexElement(
  centerX: number,
  centerY: number,
  q: number,
  r: number,
  config: Partial<HexRenderConfig> = {}
): SVGPolygonElement {
  const cfg = { ...DEFAULT_HEX_CONFIG, ...config };
  const vertices = getHexVertices(centerX, centerY, cfg.size);
  const points = vertices.map((v) => v.join(",")).join(" ");

  const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  polygon.setAttribute("points", points);
  polygon.setAttribute("fill", cfg.fill);
  polygon.setAttribute("stroke", cfg.stroke);
  polygon.setAttribute("stroke-width", String(cfg.strokeWidth));
  polygon.setAttribute("class", "hex");
  polygon.setAttribute("data-q", String(q));
  polygon.setAttribute("data-r", String(r));

  return polygon;
}

export function createHighlightElement(
  centerX: number,
  centerY: number,
  type: "selection" | "legal" | "target" | "hover",
  size: number
): SVGCircleElement {
  const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circle.setAttribute("cx", String(centerX));
  circle.setAttribute("cy", String(centerY));

  switch (type) {
    case "selection":
      circle.setAttribute("r", String(size + 5));
      circle.setAttribute("fill", "none");
      circle.setAttribute("stroke", "#ffdd00");
      circle.setAttribute("stroke-width", "2");
      break;
    case "legal":
      circle.setAttribute("r", String(size * 0.6));
      circle.setAttribute("fill", "#4a7a4a");
      circle.setAttribute("opacity", "0.5");
      break;
    case "target":
      circle.setAttribute("r", String(size * 0.8));
      circle.setAttribute("fill", "#dd4444");
      circle.setAttribute("opacity", "0.4");
      break;
    case "hover":
      circle.setAttribute("r", String(size * 0.5));
      circle.setAttribute("fill", "#aaaaaa");
      circle.setAttribute("opacity", "0.3");
      break;
  }

  circle.setAttribute("class", `highlight highlight-${type}`);
  return circle;
}

export function getHexColor(hexType: string): string {
  switch (hexType) {
    case "stone":
      return "#505050";
    case "crown":
      return "#ffd700";
    case "trampoline":
      return "#6a4a8a";
    case "plain":
    default:
      return "#2a3a3a";
  }
}

export function getPieceColor(owner: string): string {
  if (owner === "1") return "#4a7aff";
  if (owner === "2") return "#ff4a4a";
  return "#888888"; // system/mana
}

export function createPieceElement(
  centerX: number,
  centerY: number,
  pieceId: string,
  type: string,
  owner: string,
  size: number
): SVGGElement {
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.setAttribute("class", "piece");
  group.setAttribute("data-piece-id", pieceId);
  group.setAttribute("data-piece-type", type);

  const color = getPieceColor(owner);
  const radius = size * 0.5;

  // Main circle
  const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circle.setAttribute("cx", String(centerX));
  circle.setAttribute("cy", String(centerY));
  circle.setAttribute("r", String(radius));
  circle.setAttribute("fill", color);
  circle.setAttribute("stroke", "#ffffff");
  circle.setAttribute("stroke-width", "1");

  // Piece type indicator (small letter)
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
  text.setAttribute("x", String(centerX));
  text.setAttribute("y", String(centerY + size * 0.13));
  text.setAttribute("text-anchor", "middle");
  text.setAttribute("font-size", String(size * 0.4));
  text.setAttribute("font-weight", "bold");
  text.setAttribute("fill", "#ffffff");
  text.textContent = type.substring(0, 1).toUpperCase();

  group.appendChild(circle);
  group.appendChild(text);

  return group;
}

export function createManaPickupElement(
  centerX: number,
  centerY: number,
  size: number
): SVGGElement {
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  group.setAttribute("class", "mana-pickup");

  // Star-like shape
  const star = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  star.setAttribute("cx", String(centerX));
  star.setAttribute("cy", String(centerY));
  star.setAttribute("r", String(size * 0.4));
  star.setAttribute("fill", "#ffaa00");
  star.setAttribute("stroke", "#ffdd00");
  star.setAttribute("stroke-width", "1");
  star.setAttribute("opacity", "0.9");

  group.appendChild(star);

  return group;
}
