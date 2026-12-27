import { pixelToHex, formatHexKey, type HexLayout } from "../rendering/board";

export interface ClickHandler {
  onHexClick: (hexKey: string) => void;
  onHexHover: (hexKey: string | null) => void;
}

export function setupClickHandler(
  element: SVGSVGElement,
  layout: HexLayout,
  handler: ClickHandler
): () => void {
  function handleClick(e: MouseEvent) {
    const rect = element.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const hex = pixelToHex(x, y, layout);
    if (hex) {
      const hexKey = formatHexKey(hex.q, hex.r);
      handler.onHexClick(hexKey);
    }
  }

  function handleMouseMove(e: MouseEvent) {
    const rect = element.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const hex = pixelToHex(x, y, layout);
    if (hex) {
      const hexKey = formatHexKey(hex.q, hex.r);
      handler.onHexHover(hexKey);
    }
  }

  function handleMouseLeave() {
    handler.onHexHover(null);
  }

  element.addEventListener("click", handleClick);
  element.addEventListener("mousemove", handleMouseMove);
  element.addEventListener("mouseleave", handleMouseLeave);

  return () => {
    element.removeEventListener("click", handleClick);
    element.removeEventListener("mousemove", handleMouseMove);
    element.removeEventListener("mouseleave", handleMouseLeave);
  };
}

export function setupTouchHandler(
  element: SVGSVGElement,
  layout: HexLayout,
  handler: ClickHandler
): () => void {
  function handleTouchStart(e: TouchEvent) {
    const touch = e.touches[0];
    if (!touch) return;

    const rect = element.getBoundingClientRect();
    const x = touch.clientX - rect.left;
    const y = touch.clientY - rect.top;

    const hex = pixelToHex(x, y, layout);
    if (hex) {
      const hexKey = formatHexKey(hex.q, hex.r);
      handler.onHexClick(hexKey);
    }
  }

  function handleTouchMove(e: TouchEvent) {
    const touch = e.touches[0];
    if (!touch) return;

    const rect = element.getBoundingClientRect();
    const x = touch.clientX - rect.left;
    const y = touch.clientY - rect.top;

    const hex = pixelToHex(x, y, layout);
    if (hex) {
      const hexKey = formatHexKey(hex.q, hex.r);
      handler.onHexHover(hexKey);
    }
  }

  function handleTouchEnd() {
    handler.onHexHover(null);
  }

  element.addEventListener("touchstart", handleTouchStart);
  element.addEventListener("touchmove", handleTouchMove);
  element.addEventListener("touchend", handleTouchEnd);

  return () => {
    element.removeEventListener("touchstart", handleTouchStart);
    element.removeEventListener("touchmove", handleTouchMove);
    element.removeEventListener("touchend", handleTouchEnd);
  };
}
