import { createInitialState, endTurn, applyAction, actionCost } from "../engine/game";
import type { Action } from "../engine/game";
import { GameState } from "../engine/state";
import { ENERGY_COSTS } from "../engine/pieces";
import { renderBoard, resetBoardCache } from "./board";
import { attachInput, createInputState, InputState } from "./input";
import { pickAction, Difficulty } from "../ai/greedy";
import { playMove, playAttack, playEndTurn, playWin } from "./sound";

const PIECE_ICON: Record<string, string> = {
  pawn: "⚔️",
  scout: "🐴",
  warden: "🏹",
  king: "👑",
};
const PLAYER_LABEL = ["⚜️ Kingdom", "☠️ Dominion"];
const PLAYER_COLOR = ["#9c6fff", "#ff8c42"];
const MAX_MANA = 10;
const LOG_STRIP_LINES = 5;
const TURN_SECONDS = 60;
const URGENT_SECONDS = 3;

function describeAction(before: GameState, after: GameState, action: Action): string {
  const p = before.currentPlayer;
  const color = PLAYER_COLOR[p];
  const who = `<span style="color:${color}">${PLAYER_LABEL[p]}</span>`;

  if (action.kind === "end-turn") return `${who} ended their turn`;

  const fromPiece = before.board.get(`${action.from!.q},${action.from!.r}`);
  const pieceIcon = fromPiece ? PIECE_ICON[fromPiece.type] : "?";
  const toKey = `${action.to.q},${action.to.r}`;

  if (action.kind === "move") {
    if (after.winner === p) return `${who} ${pieceIcon} rescued the King! 🎉`;
    return `${who} ${pieceIcon} moved`;
  }

  const killedPiece = before.board.get(toKey);
  const killedIcon = killedPiece ? PIECE_ICON[killedPiece.type] : "?";
  if (after.winner === p) return `${who} ${pieceIcon} destroyed last enemy — annihilation! 💀`;
  return `${who} ${pieceIcon} attacked ${killedIcon}`;
}

// Compact single-line for sidebar strip: just icon + verb
function describeCompact(before: GameState, after: GameState, action: Action): string {
  const p = before.currentPlayer;
  if (action.kind === "end-turn") return "— end turn";

  const fromPiece = before.board.get(`${action.from!.q},${action.from!.r}`);
  const pieceIcon = fromPiece ? PIECE_ICON[fromPiece.type] : "?";
  const toKey = `${action.to.q},${action.to.r}`;

  if (action.kind === "move") {
    if (after.winner === p) return `${pieceIcon} rescue! 🎉`;
    return `${pieceIcon} moved`;
  }

  const killedPiece = before.board.get(toKey);
  const killedIcon = killedPiece ? PIECE_ICON[killedPiece.type] : "?";
  if (after.winner === p) return `${pieceIcon} annihilation! 💀`;
  return `${pieceIcon} ⚔ ${killedIcon}`;
}

// Per-player AI flags and difficulty
const aiEnabled: [boolean, boolean] = [false, true];
const aiDifficulty: [Difficulty, Difficulty] = ["medium", "medium"];

let gameState: GameState = createInitialState();
let inputState: InputState = createInputState();
let prevState: GameState | undefined;
let lastAction: Action | null = null;
let aiThinkTimer: ReturnType<typeof setTimeout> | null = null;

let autoEndTimer: ReturnType<typeof setTimeout> | null = null;
let autoEndInterval: ReturnType<typeof setInterval> | null = null;
let countdownSecsLeft = 0;
let turnTimerTotal = TURN_SECONDS; // how many seconds the current countdown started from

let endTurnArmed = false;

function clearAutoEnd() {
  if (autoEndTimer) {
    clearTimeout(autoEndTimer);
    autoEndTimer = null;
  }
  if (autoEndInterval) {
    clearInterval(autoEndInterval);
    autoEndInterval = null;
  }
  countdownSecsLeft = 0;
  turnTimerTotal = TURN_SECONDS;
  renderStrips();
}

function scheduleAIStep() {
  if (aiThinkTimer) return;
  aiThinkTimer = setTimeout(() => {
    aiThinkTimer = null;
    const p = gameState.currentPlayer;
    if (!aiEnabled[p] || gameState.winner !== null) return;

    const action = pickAction(gameState, p, aiDifficulty[p]);
    lastAction = action;
    onChange(applyAction(gameState, action), createInputState());
    if (action.kind !== "end-turn" && gameState.winner === null) {
      scheduleAIStep();
    }
  }, 450);
}

function startTurnClock(seconds: number) {
  clearAutoEnd();
  countdownSecsLeft = seconds;
  turnTimerTotal = seconds;
  renderStrips();

  autoEndInterval = setInterval(() => {
    countdownSecsLeft = Math.max(0, countdownSecsLeft - 1);
    renderStrips();
  }, 1000);

  autoEndTimer = setTimeout(() => {
    clearAutoEnd();
    doEndTurn();
  }, seconds * 1000);
}

function startAutoEnd() {
  clearAutoEnd();
  countdownSecsLeft = URGENT_SECONDS;
  turnTimerTotal = TURN_SECONDS; // keep 60 as the max so the arc position is consistent
  renderStrips();

  autoEndInterval = setInterval(() => {
    countdownSecsLeft = Math.max(0, countdownSecsLeft - 1);
    renderStrips();
  }, 1000);

  autoEndTimer = setTimeout(() => {
    clearAutoEnd();
    doEndTurn();
  }, URGENT_SECONDS * 1000);
}

function doEndTurn() {
  clearAutoEnd();
  lastAction = { kind: "end-turn", to: { q: 0, r: 0 } };
  onChange(endTurn(gameState), createInputState());
}

function disarmOnAction() {
  if (endTurnArmed) resetEndTurnArmed();
}

function getGame() {
  return gameState;
}

function getInput() {
  return inputState;
}

function onChange(newGame: GameState, newInput: InputState, gameChanged = true, action?: Action) {
  if (action) lastAction = action;
  prevState = gameState;
  gameState = newGame;
  inputState = newInput;
  render();

  if (gameChanged && lastAction && prevState) {
    const p = prevState.currentPlayer;
    const desc = describeAction(prevState, gameState, lastAction);
    const compact = describeCompact(prevState, gameState, lastAction);
    const isEvent = gameState.winner !== null;
    appendLog(desc, compact, p, isEvent);

    if (gameState.winner !== null) {
      playWin();
      disarmOnAction();
    } else if (lastAction.kind === "move") {
      playMove();
      disarmOnAction();
    } else if (lastAction.kind === "attack") {
      playAttack();
      disarmOnAction();
    } else if (lastAction.kind === "end-turn") {
      playEndTurn();
    }

    lastAction = null;
  }

  if (gameChanged) {
    if (gameState.winner !== null) {
      clearAutoEnd();
      return;
    }
    if (aiEnabled[gameState.currentPlayer]) {
      clearAutoEnd();
      scheduleAIStep();
      return;
    }
    const turnChanged = prevState?.currentPlayer !== gameState.currentPlayer;
    if (gameState.energy[gameState.currentPlayer] === 0) {
      // Mana exhausted — switch to urgent 3s countdown (replaces any running 60s clock)
      startAutoEnd();
    } else if (turnChanged || autoEndTimer === null) {
      // New turn or first render — start the 60s clock
      startTurnClock(TURN_SECONDS);
    }
  }
}

// --- Mana strips ---

function cheapestCostForHex(h: { q: number; r: number }): number | null {
  const p = gameState.currentPlayer;
  const piece = gameState.board.get(`${h.q},${h.r}`);
  if (!piece || piece.owner !== p) return null;
  const used = gameState.usedThisTurn.get(piece.id) ?? 0;
  const moveCost = actionCost(ENERGY_COSTS[piece.type].move, used);
  const attackCost =
    ENERGY_COSTS[piece.type].attack > 0
      ? actionCost(ENERGY_COSTS[piece.type].attack, used)
      : Infinity;
  return Math.min(moveCost, attackCost);
}

function pendingCost(): number | null {
  // Selected piece: use min cost from legal moves, or fall back to cheapest possible
  if (inputState.selected) {
    if (inputState.legalMoves.length > 0) {
      return Math.min(...inputState.legalMoves.map((m) => m.cost));
    }
    return cheapestCostForHex(inputState.selected);
  }
  // Hovering a friendly piece
  if (inputState.hoveredHex) {
    return cheapestCostForHex(inputState.hoveredHex);
  }
  return null;
}

function renderStrips() {
  const cost = pendingCost();
  renderManaStrip(strip1, 1, gameState, cost);
  renderManaStrip(strip0, 0, gameState, cost);
  const active = gameState.currentPlayer;
  const secs = autoEndTimer !== null ? countdownSecsLeft : null;
  updateClock(clockBtn0, 0, active, secs, turnTimerTotal);
  updateClock(clockBtn1, 1, active, secs, turnTimerTotal);
}

function renderManaStrip(
  el: HTMLElement,
  player: 0 | 1,
  state: GameState,
  highlightCost: number | null
) {
  const energy = state.energy[player];
  const maxEnergy = state.maxEnergy[player];
  const color = PLAYER_COLOR[player];
  const isActive = state.currentPlayer === player && state.winner === null;
  const cost = isActive ? highlightCost : null;

  const pipsEl = el.querySelector(".pips")!;
  pipsEl.innerHTML = "";

  for (let i = 0; i < MAX_MANA; i++) {
    const pip = document.createElement("div");
    if (i < energy) {
      pip.className = cost !== null && i < cost ? "pip filled pip-spend" : "pip filled";
      pip.style.background = color;
    } else if (i < maxEnergy) {
      pip.className = cost !== null && i < cost ? "pip empty pip-short" : "pip empty";
      pip.style.background = color;
    } else if (cost !== null && i < cost) {
      // beyond maxEnergy but within cost — show as missing
      pip.className = "pip empty pip-short";
      pip.style.background = color;
    } else {
      pip.className = "pip future";
      pip.style.background = "#5a4a30";
    }
    pipsEl.appendChild(pip);
  }

  const labelEl = el.querySelector(".player-label") as HTMLElement;
  labelEl.style.color = isActive ? color : "#6a5030";
  labelEl.style.opacity = isActive ? "1" : "0.7";

  const countEl = el.querySelector(".mana-count") as HTMLElement;
  countEl.textContent = `${energy}/${maxEnergy}`;
  countEl.style.color = isActive ? color : "#6a5030";
  countEl.style.opacity = isActive ? "1" : "0.7";

  const needEl = el.querySelector(".mana-need") as HTMLElement;
  needEl.textContent = "";
}

// --- DOM ---

// Board layer — sits behind everything
const boardCol = document.createElement("div");
boardCol.className = "board-col";
document.body.appendChild(boardCol);

const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
svg.setAttribute("touch-action", "none");
boardCol.appendChild(svg);

// UI overlay — sits above the board
const uiOverlay = document.createElement("div");
uiOverlay.className = "ui-overlay";
document.body.appendChild(uiOverlay);

const CLOCK_R = 16; // SVG clock circle radius
const CLOCK_CIRC = 2 * Math.PI * CLOCK_R;

function makeClockSVG(): { svg: SVGSVGElement; arc: SVGCircleElement; label: SVGTextElement } {
  const ns = "http://www.w3.org/2000/svg";
  const size = 44;
  const cx = size / 2;
  const cy = size / 2;

  const svgEl = document.createElementNS(ns, "svg") as SVGSVGElement;
  svgEl.setAttribute("width", String(size));
  svgEl.setAttribute("height", String(size));
  svgEl.setAttribute("viewBox", `0 0 ${size} ${size}`);

  // Background track
  const track = document.createElementNS(ns, "circle");
  track.setAttribute("cx", String(cx));
  track.setAttribute("cy", String(cy));
  track.setAttribute("r", String(CLOCK_R));
  track.setAttribute("fill", "none");
  track.setAttribute("stroke", "#2e1a08");
  track.setAttribute("stroke-width", "3");
  svgEl.appendChild(track);

  // Progress arc
  const arc = document.createElementNS(ns, "circle") as SVGCircleElement;
  arc.setAttribute("cx", String(cx));
  arc.setAttribute("cy", String(cy));
  arc.setAttribute("r", String(CLOCK_R));
  arc.setAttribute("fill", "none");
  arc.setAttribute("stroke", "#f5c842");
  arc.setAttribute("stroke-width", "3");
  arc.setAttribute("stroke-linecap", "round");
  arc.setAttribute("stroke-dasharray", String(CLOCK_CIRC));
  arc.setAttribute("stroke-dashoffset", "0");
  arc.setAttribute("transform", `rotate(-90 ${cx} ${cy})`);
  arc.classList.add("clock-arc");
  svgEl.appendChild(arc);

  // Center label
  const label = document.createElementNS(ns, "text") as SVGTextElement;
  label.setAttribute("x", String(cx));
  label.setAttribute("y", String(cy + 5));
  label.setAttribute("text-anchor", "middle");
  label.setAttribute("font-family", "Georgia, serif");
  label.setAttribute("font-size", "11");
  label.setAttribute("fill", "#f5c842");
  label.classList.add("clock-label");
  label.textContent = "⏭";
  svgEl.appendChild(label);

  return { svg: svgEl, arc, label };
}

function makeClockBtn(player: 0 | 1): {
  btn: HTMLButtonElement;
  arc: SVGCircleElement;
  label: SVGTextElement;
} {
  const btn = document.createElement("button");
  btn.className = "turn-clock-btn";
  btn.title = "End Turn";

  const { svg: svgEl, arc, label } = makeClockSVG();
  btn.appendChild(svgEl);

  btn.addEventListener("click", () => {
    if (gameState.currentPlayer !== player || gameState.winner !== null) return;
    armOrFireEndTurn();
  });

  return { btn, arc, label };
}

function updateClock(
  ctx: { btn: HTMLButtonElement; arc: SVGCircleElement; label: SVGTextElement },
  player: 0 | 1,
  activePlayer: 0 | 1,
  secsLeft: number | null,
  total: number
) {
  const isActive = player === activePlayer && gameState.winner === null;
  ctx.btn.disabled = !isActive;

  if (!isActive || secsLeft === null) {
    // Inactive player: show skip icon, full arc
    ctx.arc.setAttribute("stroke-dashoffset", "0");
    ctx.arc.setAttribute("stroke", "#2e1a08");
    ctx.label.textContent = "⏭";
    ctx.label.setAttribute("fill", "#3a2010");
    ctx.label.setAttribute("font-size", "11");
    ctx.btn.classList.remove("clock-urgent");
    return;
  }

  const fraction = secsLeft / total;
  const offset = CLOCK_CIRC * (1 - fraction);
  ctx.arc.setAttribute("stroke-dashoffset", String(offset));

  const isUrgent = total <= URGENT_SECONDS || endTurnArmed;
  ctx.btn.classList.toggle("clock-urgent", isUrgent);

  const color = isUrgent ? "#ff4422" : secsLeft <= 10 ? "#ff9c3a" : "#f5c842";
  ctx.arc.setAttribute("stroke", color);
  ctx.label.setAttribute("fill", color);
  ctx.label.textContent = "⏭";
  ctx.label.setAttribute("font-size", "11");
}

function makeManaStrip(player: 0 | 1): {
  strip: HTMLElement;
  clockCtx: { btn: HTMLButtonElement; arc: SVGCircleElement; label: SVGTextElement };
} {
  const strip = document.createElement("div");
  strip.className = "mana-strip";
  strip.dataset["player"] = String(player);

  const top = document.createElement("div");
  top.className = "mana-strip-top";

  const label = document.createElement("div");
  label.className = "player-label";
  label.textContent = PLAYER_LABEL[player];

  const count = document.createElement("div");
  count.className = "mana-count";

  top.appendChild(label);
  top.appendChild(count);

  const pipsRow = document.createElement("div");
  pipsRow.className = "pips-row";

  const pips = document.createElement("div");
  pips.className = "pips";

  const need = document.createElement("div");
  need.className = "mana-need";

  pipsRow.appendChild(pips);
  pipsRow.appendChild(need);

  const clockCtx = makeClockBtn(player);

  const content = document.createElement("div");
  content.className = "mana-strip-content";
  content.appendChild(top);
  content.appendChild(pipsRow);

  strip.appendChild(content);
  strip.appendChild(clockCtx.btn);
  return { strip, clockCtx };
}

// Player 1 bar — top
const { strip: strip1, clockCtx: clockBtn1 } = makeManaStrip(1);
uiOverlay.appendChild(strip1);

// Player 0 bar — bottom
const { strip: strip0, clockCtx: clockBtn0 } = makeManaStrip(0);
uiOverlay.appendChild(strip0);

// Clicking either player name opens the menu
for (const strip of [strip0, strip1]) {
  (strip.querySelector(".player-label") as HTMLElement).addEventListener("click", () => {
    settingsOverlay.classList.add("open");
  });
  (strip.querySelector(".player-label") as HTMLElement).style.cursor = "pointer";
}

// Left panel — log strip, vertically centered
const sidebar = document.createElement("div");
sidebar.className = "sidebar";
uiOverlay.appendChild(sidebar);

// Log strip — fills remaining height
const logStrip = document.createElement("div");
logStrip.className = "log-strip";
logStrip.title = "Click to open full log";

const logStripLines = document.createElement("div");
logStripLines.className = "log-strip-lines";

logStrip.appendChild(logStripLines);
sidebar.appendChild(logStrip);

function resetEndTurnArmed() {
  endTurnArmed = false;
  renderStrips();
  if (menuEndTurnBtn) {
    menuEndTurnBtn.classList.remove("armed");
    const sp = menuEndTurnBtn.querySelector("span");
    if (sp) sp.textContent = "⏭ End Turn";
  }
}

function armOrFireEndTurn() {
  if (gameState.energy[gameState.currentPlayer] === 0 || endTurnArmed) {
    resetEndTurnArmed();
    doEndTurn();
  } else {
    endTurnArmed = true;
    renderStrips();
  }
}

// --- Overlays ---

function makeOverlay(): { overlay: HTMLElement; panel: HTMLElement } {
  const overlay = document.createElement("div");
  overlay.className = "overlay";
  document.body.appendChild(overlay);

  const panel = document.createElement("div");
  panel.className = "overlay-panel";
  overlay.appendChild(panel);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.classList.remove("open");
  });

  return { overlay, panel };
}

function makeOverlayHeader(title: string, panel: HTMLElement): void {
  const header = document.createElement("div");
  header.className = "overlay-title";
  header.innerHTML = `${title} <button class="overlay-close" title="Close">✕</button>`;
  panel.appendChild(header);
  (header.querySelector(".overlay-close") as HTMLElement).addEventListener("click", () =>
    panel.parentElement!.classList.remove("open")
  );
}

// Settings overlay
const { overlay: settingsOverlay, panel: settingsPanel } = makeOverlay();
makeOverlayHeader("⚙ Menu", settingsPanel);
settingsOverlay.addEventListener("click", (e) => {
  if (e.target === settingsOverlay) resetMenuArmed();
});
// Also reset when the ✕ close button is used (added by makeOverlayHeader)
settingsPanel.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).classList.contains("overlay-close")) resetMenuArmed();
});

const turnLog = document.createElement("div");
turnLog.className = "turn-log";

logStrip.addEventListener("click", () => {
  turnLog.scrollTop = turnLog.scrollHeight;
  settingsOverlay.classList.add("open");
});

function resetMenuArmed() {
  restartArmed = false;
  restartBtn.textContent = "↺ New Game";
  resetEndTurnArmed();
}

function toggleSettings() {
  if (settingsOverlay.classList.contains("open")) {
    resetMenuArmed();
  }
  settingsOverlay.classList.toggle("open");
}

// New Game
let restartArmed = false;
const restartBtn = document.createElement("button");
restartBtn.textContent = "↺ New Game";
restartBtn.className = "btn-new-game";
restartBtn.addEventListener("click", () => {
  if (gameState.winner === null && !restartArmed) {
    restartArmed = true;
    restartBtn.textContent = "↺ Sure?";
    restartBtn.style.opacity = "1";
    return;
  }
  restartArmed = false;
  restartBtn.textContent = "↺ New Game";
  if (aiThinkTimer) {
    clearTimeout(aiThinkTimer);
    aiThinkTimer = null;
  }
  clearAutoEnd();
  resetBoardCache();
  clearLog();
  svg.innerHTML = "";
  prevState = undefined;
  settingsOverlay.classList.remove("open");
  onChange(createInitialState(), createInputState());
  appendLog("Game starts", "⚔ game starts", undefined, true);
});
settingsPanel.appendChild(restartBtn);

// End Turn in menu
const menuEndTurnBtn = document.createElement("button");
menuEndTurnBtn.className = "btn-end-turn";
menuEndTurnBtn.style.cssText = "width:100%; position:relative; overflow:hidden;";
menuEndTurnBtn.innerHTML = `<span>⏭ End Turn</span>`;
menuEndTurnBtn.addEventListener("click", () => {
  if (gameState.energy[gameState.currentPlayer] === 0 || endTurnArmed) {
    settingsOverlay.classList.remove("open");
    resetEndTurnArmed();
    doEndTurn();
  } else {
    endTurnArmed = true;
    menuEndTurnBtn.querySelector("span")!.textContent = "⏭ Confirm?";
    menuEndTurnBtn.classList.add("armed");
  }
});
settingsPanel.appendChild(menuEndTurnBtn);

// AI controls
function panelSection(text: string): HTMLElement {
  const el = document.createElement("div");
  el.className = "overlay-title";
  el.textContent = text;
  el.style.marginTop = "4px";
  return el;
}

settingsPanel.appendChild(panelSection("AI Players"));

function makeAIControls(player: 0 | 1) {
  const color = PLAYER_COLOR[player];
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex; flex-direction:column; gap:5px;";

  const btn = document.createElement("button");
  btn.className = "btn-ai";
  btn.style.cssText = `color:${color}; border-color:${color};`;

  function refreshBtn() {
    btn.textContent = `🤖 ${PLAYER_LABEL[player]}: ${aiEnabled[player] ? "ON" : "OFF"}`;
    btn.style.opacity = aiEnabled[player] ? "1" : "0.4";
  }

  btn.addEventListener("click", () => {
    aiEnabled[player] = !aiEnabled[player];
    refreshBtn();
    if (aiEnabled[player] && gameState.currentPlayer === player && gameState.winner === null) {
      scheduleAIStep();
    }
  });
  refreshBtn();
  wrap.appendChild(btn);

  const difficulties: Difficulty[] = ["easy", "medium", "hard"];
  const diffWrap = document.createElement("div");
  diffWrap.style.cssText = "display:flex; gap:4px;";

  for (const d of difficulties) {
    const db = document.createElement("button");
    db.textContent = d;
    db.className = "btn-diff";
    db.style.cssText = `color:${color}; border-color:${color};`;

    function refreshDiff() {
      db.style.opacity = aiDifficulty[player] === d ? "1" : "0.28";
      db.style.fontWeight = aiDifficulty[player] === d ? "bold" : "normal";
    }

    db.addEventListener("click", () => {
      aiDifficulty[player] = d;
      diffWrap.querySelectorAll("button").forEach((b, i) => {
        (b as HTMLButtonElement).style.opacity = difficulties[i] === d ? "1" : "0.28";
        (b as HTMLButtonElement).style.fontWeight = difficulties[i] === d ? "bold" : "normal";
      });
    });
    refreshDiff();
    diffWrap.appendChild(db);
  }

  wrap.appendChild(diffWrap);
  return wrap;
}

settingsPanel.appendChild(makeAIControls(0));
settingsPanel.appendChild(makeAIControls(1));

// GitHub link
const ghLink = document.createElement("a");
ghLink.href = "https://github.com/linnienaryshkin/hexality_rework";
ghLink.target = "_blank";
ghLink.rel = "noopener";
ghLink.textContent = "⌥ GitHub";
ghLink.style.cssText =
  "font-size:.68rem; color:#4a3820; text-decoration:none; letter-spacing:.04em; opacity:.6;";
ghLink.addEventListener("mouseover", () => (ghLink.style.opacity = "1"));
ghLink.addEventListener("mouseout", () => (ghLink.style.opacity = ".6"));
settingsPanel.appendChild(ghLink);

// Log in menu
settingsPanel.appendChild(panelSection("Turn Log"));
settingsPanel.appendChild(turnLog);

// --- Log ---

function appendLog(text: string, compact: string, player?: number, isEvent?: boolean) {
  const modifier = isEvent ? " event" : player === 0 ? " kingdom" : player === 1 ? " dominion" : "";

  // Full log in overlay
  const line = document.createElement("div");
  line.className = "log-line" + modifier;
  line.innerHTML = text;
  turnLog.appendChild(line);
  turnLog.scrollTop = turnLog.scrollHeight;

  // Compact strip entry
  const entry = document.createElement("div");
  entry.className = "log-strip-entry" + modifier;
  entry.textContent = compact;
  logStripLines.appendChild(entry);
  while (logStripLines.children.length > LOG_STRIP_LINES) {
    logStripLines.removeChild(logStripLines.firstChild!);
  }
}

function clearLog() {
  turnLog.innerHTML = "";
  logStripLines.innerHTML = "";
}

// --- Render ---

function render() {
  renderBoard(svg, gameState, inputState, prevState);
  renderStrips();
}

// --- Input + keyboard ---

attachInput(svg, getGame, getInput, onChange, disarmOnAction);

document.addEventListener("keydown", (e) => {
  if (e.code === "Escape") {
    if (settingsOverlay.classList.contains("open")) {
      settingsOverlay.classList.remove("open");
    } else {
      toggleSettings();
    }
    return;
  }
  if (e.code === "Space" && !e.repeat) {
    e.preventDefault();
    if (settingsOverlay.classList.contains("open")) return;
    armOrFireEndTurn();
  }
});

render();
appendLog("Game starts", "⚔ game starts", undefined, true);
