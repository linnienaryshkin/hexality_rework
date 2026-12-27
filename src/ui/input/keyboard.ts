export interface KeyboardHandler {
  onEndTurn?: () => void;
  onCyclePiece?: () => void;
  onCancel?: () => void;
}

export function setupKeyboardHandler(handler: KeyboardHandler): () => void {
  function handleKeyDown(e: KeyboardEvent) {
    switch (e.code) {
      case "Space":
        e.preventDefault();
        handler.onEndTurn?.();
        break;
      case "Tab":
        e.preventDefault();
        handler.onCyclePiece?.();
        break;
      case "Escape":
        e.preventDefault();
        handler.onCancel?.();
        break;
    }
  }

  window.addEventListener("keydown", handleKeyDown);

  return () => {
    window.removeEventListener("keydown", handleKeyDown);
  };
}
