import {
  ACTIONS,
  createInitialState,
  endTurn,
  exhaustCost,
  hasAnyLegalAction,
} from "../engine/game";
import type { PlayerAction } from "../engine/game";
import type { GameState } from "../engine/state";
import { PIECE_DEFS, OverlayKind } from "../engine/pieces";
import { renderBoard, resetBoardCache } from "./board";
import { attachInput, createInputState, previewAction, InputState } from "./input";
import { pickAction, Difficulty } from "../ai/greedy";
import { playWalk, playAttack, playEndTurn, playWin, playSupport, playHexType } from "./sound";
import {
  PLAYER_LABEL,
  PLAYER_COLOR,
  describeEndTurn,
  describeFrame,
  describeWin,
} from "./describe";
import { framesFor } from "./playback";
import type { Frame } from "./playback";
import type { LogLine } from "./describe";

const MAX_MANA = 6;
const LOG_STRIP_LINES = 5;
const TOTAL_TIME_MS = 5 * 60 * 1000;
const URGENT_SECONDS = 3;
/** How long each Action of a chain is on screen before the next one plays. */
const STEP_MS = 320;
const LAST_STEP_MS = 220;

// Per-player AI flags and difficulty
const aiEnabled: [boolean, boolean] = [false, true];
const aiDifficulty: [Difficulty, Difficulty] = ["medium", "medium"];

/** The authoritative state: always the result of every command so far, already resolved. */
let gameState: GameState = createInitialState();
/** What is on screen. Trails `gameState` while a chain of Actions is animating. */
let shown: GameState = gameState;
let inputState: InputState = createInputState();
let aiThinkTimer: ReturnType<typeof setTimeout> | null = null;

let playbackTimer: ReturnType<typeof setTimeout> | null = null;
let playing = false;

let playerTimeMs: [number, number] = [TOTAL_TIME_MS, TOTAL_TIME_MS];
let clockInterval: ReturnType<typeof setInterval> | null = null;
let lastTickTime: number = 0;
let clockRunning = false;

let autoEndTimer: ReturnType<typeof setTimeout> | null = null;
let noActionsHighlight = false;

let endTurnArmed = false;

function startChessClock() {
  if (clockInterval) return;
  lastTickTime = performance.now();
  clockRunning = true;
  clockInterval = setInterval(() => {
    const now = performance.now();
    const elapsed = now - lastTickTime;
    lastTickTime = now;
    const p = gameState.meta.currentPlayer;
    playerTimeMs[p] = Math.max(0, playerTimeMs[p] - elapsed);
    renderStrips();
    if (playerTimeMs[p] <= 0) {
      stopChessClock();
      clearAutoEndTimer();
      cancelPlayback();
      const winner = (p === 0 ? 1 : 0) as 0 | 1;
      gameState = { ...gameState, meta: { ...gameState.meta, winner } };
      shown = gameState;
      playWin();
      render();
      renderStrips();
      appendLog({
        html: `<span style="color:${PLAYER_COLOR[winner]}">${PLAYER_LABEL[winner]}</span> wins — opponent ran out of time!`,
        compact: "⏱ time out",
        event: true,
      });
    }
  }, 100);
}

function stopChessClock() {
  if (clockInterval) {
    clearInterval(clockInterval);
    clockInterval = null;
  }
  clockRunning = false;
}

function resetChessClocks() {
  stopChessClock();
  playerTimeMs = [TOTAL_TIME_MS, TOTAL_TIME_MS];
  clearAutoEndTimer();
}

function clearAutoEndTimer() {
  if (autoEndTimer) {
    clearTimeout(autoEndTimer);
    autoEndTimer = null;
  }
  noActionsHighlight = false;
}

function startNoActionsAutoEnd() {
  if (autoEndTimer) return;
  noActionsHighlight = true;
  renderStrips();
  autoEndTimer = setTimeout(() => {
    autoEndTimer = null;
    noActionsHighlight = false;
    doEndTurn();
  }, URGENT_SECONDS * 1000);
}

function scheduleAIStep() {
  if (aiThinkTimer) return;
  aiThinkTimer = setTimeout(() => {
    aiThinkTimer = null;
    const p = gameState.meta.currentPlayer;
    if (!aiEnabled[p] || gameState.meta.winner !== null || playing) return;

    runAction(pickAction(gameState, p, aiDifficulty[p]), createInputState());
  }, 450);
}

function doEndTurn() {
  if (playing || gameState.meta.winner !== null) return;
  clearAutoEndTimer();
  runAction(endTurn(gameState.meta.currentPlayer), createInputState());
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

// --- Player Actions and playback ---

/**
 * Applies a player Action through the engine. The engine resolves the whole chain at once;
 * the new state is authoritative immediately, and the UI then plays back the Actions the
 * log gained (animation, sound, log line), derived with `framesSince`.
 */
function runAction(action: PlayerAction, newInput: InputState) {
  if (playing) return;
  const before = gameState;
  const { state, frames } = framesFor(before, action);

  inputState = newInput;
  if (state === before) {
    render();
    return;
  }

  gameState = state;
  disarmOnAction();

  if (action.id === "endTurn") {
    appendLog(describeEndTurn(action.player));
    playEndTurn();
  }

  playFrames(frames, afterPlayback);
}

function playFrames(frames: Frame[], done: () => void) {
  if (frames.length === 0) {
    shown = gameState;
    render();
    done();
    return;
  }

  playing = true;
  let i = 0;
  const tick = () => {
    const frame = frames[i++];
    const last = i >= frames.length;
    // The result (winner) is only revealed together with the last Action
    const meta = frame.state.meta;
    shown = { ...gameState, board: frame.board, meta };
    renderBoard(svg, shown, inputState, frame);
    renderStrips();
    onFramePlayed(frame, last);

    playbackTimer = setTimeout(
      () => {
        playbackTimer = null;
        if (!last) return tick();
        playing = false;
        shown = gameState;
        render();
        done();
      },
      last ? LAST_STEP_MS : STEP_MS
    );
  };
  tick();
}

/** Log line and sound for one Action, played in sync with its animation. */
function onFramePlayed(frame: Frame, last: boolean) {
  const line = describeFrame(frame);
  if (line) appendLog(line);

  switch (frame.action.id) {
    case "walk":
    case "jump":
      playWalk();
      break;
    case "melee":
    case "shoot":
    case "strike":
    case "scare":
      playAttack();
      break;
    case "swap":
    case "rally":
      playSupport();
      break;
    case "manaSpawn":
    case "manaCollect":
      playHexType();
      break;
    default:
      break;
  }

  const winner = gameState.meta.winner;
  if (last && winner !== null) {
    appendLog(describeWin(frame, winner));
    playWin();
  }
}

function cancelPlayback() {
  if (playbackTimer) clearTimeout(playbackTimer);
  playbackTimer = null;
  playing = false;
}

/** What happens once the board has caught up with the state: clocks, AI, auto end turn. */
function afterPlayback() {
  if (gameState.meta.winner !== null) {
    stopChessClock();
    clearAutoEndTimer();
    return;
  }
  if (aiEnabled[gameState.meta.currentPlayer]) {
    stopChessClock();
    clearAutoEndTimer();
    scheduleAIStep();
    return;
  }
  clearAutoEndTimer();
  if (!clockRunning) startChessClock();
  const p = gameState.meta.currentPlayer;
  if (gameState.meta.mana[p] === 0 || !hasAnyLegalAction(gameState)) {
    startNoActionsAutoEnd();
  }
}

/** Selection and hover changes: re-render only, the game and the log are untouched. */
function onInput(newInput: InputState) {
  inputState = newInput;
  render();
}

// --- Mana strips ---

function cheapestCostForHex(h: { q: number; r: number }): number | null {
  const p = gameState.meta.currentPlayer;
  const piece = gameState.board.pieces.get(`${h.q},${h.r}`);
  if (!piece || piece.owner !== p) return null;
  let exhausted = 0;
  const prefix = piece.id + ":";
  for (const [k, v] of gameState.meta.exhaustion) {
    if (k.startsWith(prefix)) exhausted += v;
  }
  const def = PIECE_DEFS[piece.type];
  return Math.min(...def.actions.map((id) => exhaustCost(ACTIONS[id].cost ?? 0, exhausted)));
}

interface PendingCost {
  cost: number;
  overlay: OverlayKind | null;
}

function pendingCost(): PendingCost | null {
  // Hovering a target hex while a piece is selected: show exactly what a click would cost
  const preview = previewAction(inputState);
  if (preview) return { cost: preview.cost, overlay: preview.overlay };

  if (inputState.selected) {
    if (inputState.legalActions.length > 0) {
      return { cost: Math.min(...inputState.legalActions.map((m) => m.cost)), overlay: null };
    }
    const c = cheapestCostForHex(inputState.selected);
    return c === null ? null : { cost: c, overlay: null };
  }
  if (inputState.hoveredHex) {
    const c = cheapestCostForHex(inputState.hoveredHex);
    return c === null ? null : { cost: c, overlay: null };
  }
  return null;
}

function renderStrips() {
  const pending = pendingCost();
  renderManaStrip(strip1, 1, shown, pending);
  renderManaStrip(strip0, 0, shown, pending);
  const active = gameState.meta.currentPlayer;
  updateClock(clockBtn0, 0, active, playerTimeMs[0]);
  updateClock(clockBtn1, 1, active, playerTimeMs[1]);
}

function renderManaStrip(
  el: HTMLElement,
  player: 0 | 1,
  state: GameState,
  pending: PendingCost | null
) {
  const mana = state.meta.mana[player];
  const maxMana = state.meta.maxMana[player];
  const color = PLAYER_COLOR[player];
  const isActive = state.meta.currentPlayer === player && state.meta.winner === null;
  const cost = isActive && pending ? pending.cost : null;
  const overlayClass = isActive && pending?.overlay ? ` pip-${pending.overlay}` : "";

  const pipsEl = el.querySelector(".pips")!;
  pipsEl.innerHTML = "";

  for (let i = 0; i < MAX_MANA; i++) {
    const pip = document.createElement("div");
    if (i < mana) {
      pip.className =
        cost !== null && i < cost ? `pip filled pip-spend${overlayClass}` : "pip filled";
      pip.style.background = color;
    } else if (i < maxMana) {
      pip.className = cost !== null && i < cost ? "pip empty pip-short" : "pip empty";
      pip.style.background = color;
    } else if (cost !== null && i < cost) {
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
  countEl.textContent = `${mana}/${maxMana}`;
  countEl.style.color = isActive ? color : "#6a5030";
  countEl.style.opacity = isActive ? "1" : "0.7";

  const needEl = el.querySelector(".mana-need") as HTMLElement;
  needEl.textContent = "";
}

// --- DOM ---

const boardCol = document.createElement("div");
boardCol.className = "board-col";
document.body.appendChild(boardCol);

const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
svg.setAttribute("touch-action", "none");
boardCol.appendChild(svg);

const uiOverlay = document.createElement("div");
uiOverlay.className = "ui-overlay";
document.body.appendChild(uiOverlay);

const CLOCK_R = 16;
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

  const track = document.createElementNS(ns, "circle");
  track.setAttribute("cx", String(cx));
  track.setAttribute("cy", String(cy));
  track.setAttribute("r", String(CLOCK_R));
  track.setAttribute("fill", "none");
  track.setAttribute("stroke", "#2e1a08");
  track.setAttribute("stroke-width", "3");
  svgEl.appendChild(track);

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
    if (gameState.meta.currentPlayer !== player || gameState.meta.winner !== null) return;
    armOrFireEndTurn();
  });

  return { btn, arc, label };
}

function formatTime(ms: number): string {
  const totalSecs = Math.ceil(ms / 1000);
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function updateClock(
  ctx: { btn: HTMLButtonElement; arc: SVGCircleElement; label: SVGTextElement },
  player: 0 | 1,
  activePlayer: 0 | 1,
  timeMs: number
) {
  const isActive = player === activePlayer && gameState.meta.winner === null;
  ctx.btn.disabled = !isActive;

  const fraction = timeMs / TOTAL_TIME_MS;
  const offset = CLOCK_CIRC * (1 - fraction);
  ctx.arc.setAttribute("stroke-dashoffset", String(offset));

  const secsLeft = timeMs / 1000;
  const isUrgent = (isActive && secsLeft <= 30) || endTurnArmed;
  const highlight = isActive && noActionsHighlight;

  ctx.btn.classList.toggle("clock-urgent", isUrgent);
  ctx.btn.classList.toggle("clock-highlight", highlight);

  if (!isActive) {
    ctx.arc.setAttribute("stroke", "#2e1a08");
    ctx.label.textContent = formatTime(timeMs);
    ctx.label.setAttribute("fill", "#3a2010");
    ctx.label.setAttribute("font-size", "9");
    return;
  }

  const color = isUrgent ? "#ff4422" : secsLeft <= 60 ? "#ff9c3a" : "#f5c842";
  ctx.arc.setAttribute("stroke", color);
  ctx.label.setAttribute("fill", color);
  ctx.label.textContent = formatTime(timeMs);
  ctx.label.setAttribute("font-size", "9");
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

// Left panel — log strip
const sidebar = document.createElement("div");
sidebar.className = "sidebar";
uiOverlay.appendChild(sidebar);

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
  if (gameState.meta.mana[gameState.meta.currentPlayer] === 0 || endTurnArmed) {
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
settingsPanel.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).classList.contains("overlay-close")) resetMenuArmed();
});

const actionLog = document.createElement("div");
actionLog.className = "action-log";

logStrip.addEventListener("click", () => {
  actionLog.scrollTop = actionLog.scrollHeight;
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
  if (gameState.meta.winner === null && !restartArmed) {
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
  cancelPlayback();
  resetChessClocks();
  resetBoardCache();
  clearLog();
  svg.innerHTML = "";
  settingsOverlay.classList.remove("open");
  gameState = createInitialState();
  shown = gameState;
  inputState = createInputState();
  render();
  appendLog(GAME_START);
  afterPlayback();
});
settingsPanel.appendChild(restartBtn);

// End Turn in menu
const menuEndTurnBtn = document.createElement("button");
menuEndTurnBtn.className = "btn-end-turn";
menuEndTurnBtn.style.cssText = "width:100%; position:relative; overflow:hidden;";
menuEndTurnBtn.innerHTML = `<span>⏭ End Turn</span>`;
menuEndTurnBtn.addEventListener("click", () => {
  if (gameState.meta.mana[gameState.meta.currentPlayer] === 0 || endTurnArmed) {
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
    if (
      aiEnabled[player] &&
      gameState.meta.currentPlayer === player &&
      gameState.meta.winner === null
    ) {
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
settingsPanel.appendChild(panelSection("Action Log"));
settingsPanel.appendChild(actionLog);

// --- Action Log ---

const GAME_START: LogLine = { html: "Game starts", compact: "⚔ game starts", event: true };

function appendLog(line: LogLine) {
  const modifier = line.event
    ? " event"
    : line.player === 0
      ? " kingdom"
      : line.player === 1
        ? " dominion"
        : "";

  const row = document.createElement("div");
  row.className = "log-line" + modifier;
  row.innerHTML = line.html;
  actionLog.appendChild(row);
  actionLog.scrollTop = actionLog.scrollHeight;

  const entry = document.createElement("div");
  entry.className = "log-strip-entry" + modifier;
  entry.textContent = line.compact;
  logStripLines.appendChild(entry);
  while (logStripLines.children.length > LOG_STRIP_LINES) {
    logStripLines.removeChild(logStripLines.firstChild!);
  }
}

function clearLog() {
  actionLog.innerHTML = "";
  logStripLines.innerHTML = "";
}

// --- Render ---

function render() {
  renderBoard(svg, shown, inputState);
  renderStrips();
}

// --- Input + keyboard ---

attachInput(svg, getGame, getInput, {
  onInput,
  onAction: runAction,
  onPieceSelect: disarmOnAction,
  isLocked: () => playing,
});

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
appendLog(GAME_START);
