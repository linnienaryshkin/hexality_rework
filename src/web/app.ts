import {
  ACTIONS,
  DEFAULT_CONFIG,
  EMPTY_BOARD,
  GRACE_MS,
  MAX_MANA,
  PLAYER_ACTORS,
  TURN_TIME_MS,
  actorManaCap,
  endTurn,
  exhaustCost,
  hasAnyLegalAction,
  pieceAt,
} from "../engine/game";
import type { ActorId, Board, GameConfig, LogAction } from "../engine/model";
import { PIECE_DEFS } from "../engine/pieces";
import type { OverlayKind } from "../engine/pieces";
import { renderBoard, resetBoardCache } from "./board";
import { attachInput, createInputState, previewAction } from "./input";
import type { InputState } from "./input";
import { pickAction } from "../ai/greedy";
import type { Difficulty } from "../ai/greedy";
import {
  playWalk,
  playAttack,
  playEndTurn,
  playWin,
  playSupport,
  playHexType,
  playSpawn,
} from "./sound";
import { PLAYER_LABEL, PLAYER_COLOR, describeEndTurn, describeFrame } from "./describe";
import { framesFor, framesSetup } from "./playback";
import type { Frame } from "./playback";
import type { LogLine } from "./describe";
import { registerServiceWorker } from "./pwa";

registerServiceWorker();

const LOG_STRIP_LINES = 5;
/** How long each Action of a chain is on screen before the next one plays. */
const STEP_MS = 320;
const LAST_STEP_MS = 220;

const config: GameConfig = { ...DEFAULT_CONFIG, turnMs: TURN_TIME_MS, onTimeout: "endTurn" };

// Per-player AI flags and difficulty
const aiEnabled: Record<ActorId, boolean> = {
  [PLAYER_ACTORS[0]]: false,
  [PLAYER_ACTORS[1]]: true,
};
const aiDifficulty: Record<ActorId, Difficulty> = {
  [PLAYER_ACTORS[0]]: "medium",
  [PLAYER_ACTORS[1]]: "medium",
};

/** The authoritative board: always the result of every command so far. */
let gameBoard: Board = EMPTY_BOARD;
/** What is on screen. Trails `gameBoard` while a chain of entries is animating. */
let shown: Board = gameBoard;
/** The setup spawns the pieces one by one; play starts only after the last one. */
function playSetup() {
  const { board, frames } = framesSetup(config);
  gameBoard = board;
  playFrames(frames, afterPlayback);
}
let inputState: InputState = createInputState();
let aiThinkTimer: ReturnType<typeof setTimeout> | null = null;

let playbackTimer: ReturnType<typeof setTimeout> | null = null;
let playing = false;

let turnTimeMs = TURN_TIME_MS;
let clockInterval: ReturnType<typeof setInterval> | null = null;
let lastTickTime: number = 0;
let clockRunning = false;

let autoEndTimer: ReturnType<typeof setTimeout> | null = null;
let noActionsHighlight = false;

let endTurnArmed = false;

/** Starts the turn clock: when it runs out, the turn ends by itself. */
function startTurnClock() {
  if (clockInterval) return;
  lastTickTime = performance.now();
  clockRunning = true;
  clockInterval = setInterval(() => {
    const now = performance.now();
    const elapsed = now - lastTickTime;
    lastTickTime = now;
    turnTimeMs = Math.max(0, turnTimeMs - elapsed);
    renderStrips();
    if (turnTimeMs <= 0 && !playing) {
      stopTurnClock();
      doEndTurn();
    }
  }, 100);
}

function stopTurnClock() {
  if (clockInterval) {
    clearInterval(clockInterval);
    clockInterval = null;
  }
  clockRunning = false;
}

function resetTurnClock() {
  stopTurnClock();
  turnTimeMs = TURN_TIME_MS;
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
  }, GRACE_MS);
}

function scheduleAIStep() {
  if (aiThinkTimer) return;
  aiThinkTimer = setTimeout(() => {
    aiThinkTimer = null;
    const p = gameBoard.actorTurn;
    if (!p || !aiEnabled[p] || gameBoard.winner !== null || playing) return;

    runAction(pickAction(gameBoard, config, p, aiDifficulty[p]), createInputState());
  }, 450);
}

function doEndTurn() {
  if (playing || gameBoard.winner !== null || !gameBoard.actorTurn) return;
  clearAutoEndTimer();
  runAction(endTurn(), createInputState());
}

function disarmOnAction() {
  if (endTurnArmed) resetEndTurnArmed();
}

function getGame() {
  return gameBoard;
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
function runAction(action: LogAction, newInput: InputState) {
  if (playing || !gameBoard.actorTurn) return;
  const before = gameBoard;
  const actor = gameBoard.actorTurn;
  const { board, frames, accepted } = framesFor(before, actor, action, config);

  inputState = newInput;
  gameBoard = board;
  if (!accepted) {
    render();
    return;
  }
  disarmOnAction();
  if (board.actorTurn !== before.actorTurn) resetTurnClock();

  if (action.id === "endTurn") {
    appendLog(describeEndTurn(actor));
    playEndTurn();
  }

  playFrames(frames, afterPlayback);
}

function playFrames(frames: Frame[], done: () => void) {
  if (frames.length === 0) {
    shown = gameBoard;
    render();
    done();
    return;
  }

  playing = true;
  let i = 0;
  const tick = () => {
    const frame = frames[i++];
    const last = i >= frames.length;
    shown = frame.board;
    renderBoard(svg, shown, inputState, frame, config);
    renderStrips();
    onFramePlayed(frame);

    playbackTimer = setTimeout(
      () => {
        playbackTimer = null;
        if (!last) return tick();
        playing = false;
        shown = gameBoard;
        render();
        done();
      },
      last ? LAST_STEP_MS : STEP_MS
    );
  };
  tick();
}

/** Log line and sound for one Action, played in sync with its animation. */
function onFramePlayed(frame: Frame) {
  const line = describeFrame(frame);
  if (line) appendLog(line);

  switch (frame.entry.action.id) {
    case "walk":
    case "fly":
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
    case "pull":
      playSupport();
      break;
    case "pieceSpawn":
      playSpawn();
      break;
    case "manaCollect":
      playHexType();
      break;
    case "gameEnd":
      playWin();
      break;
    default:
      break;
  }
}

function cancelPlayback() {
  if (playbackTimer) clearTimeout(playbackTimer);
  playbackTimer = null;
  playing = false;
}

/** What happens once the board has caught up with the state: clocks, AI, auto end turn. */
function afterPlayback() {
  if (gameBoard.winner !== null || !gameBoard.actorTurn) {
    stopTurnClock();
    clearAutoEndTimer();
    return;
  }
  const p = gameBoard.actorTurn;
  if (aiEnabled[p]) {
    stopTurnClock();
    clearAutoEndTimer();
    scheduleAIStep();
    return;
  }
  clearAutoEndTimer();
  if (!clockRunning) startTurnClock();
  const mana = gameBoard.actors[p]?.mana ?? 0;
  if (mana === 0 || !hasAnyLegalAction(gameBoard, config)) {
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
  const p = gameBoard.actorTurn;
  const piece = pieceAt(gameBoard, h);
  if (!p || !piece || piece.owner !== p || piece.type === "mana") return null;
  const def = PIECE_DEFS[piece.type];
  return Math.min(...def.actions.map((id) => exhaustCost(ACTIONS[id].cost ?? 0, piece.exhausted)));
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
  renderManaStrip(strip1, PLAYER_ACTORS[1], shown, pending);
  renderManaStrip(strip0, PLAYER_ACTORS[0], shown, pending);
  const active = gameBoard.actorTurn;
  updateClock(
    clockBtn0,
    PLAYER_ACTORS[0],
    active,
    active === PLAYER_ACTORS[0] ? turnTimeMs : TURN_TIME_MS
  );
  updateClock(
    clockBtn1,
    PLAYER_ACTORS[1],
    active,
    active === PLAYER_ACTORS[1] ? turnTimeMs : TURN_TIME_MS
  );
}

function renderManaStrip(
  el: HTMLElement,
  player: ActorId,
  board: Board,
  pending: PendingCost | null
) {
  const actor = board.actors[player];
  const mana = actor?.mana ?? 0;
  const maxMana = actor ? actorManaCap(actor, config) : config.startMana;
  const color = PLAYER_COLOR[player];
  const isActive = board.actorTurn === player && board.winner === null;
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

function makeClockBtn(player: ActorId): {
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
    if (gameBoard.actorTurn !== player || gameBoard.winner !== null) return;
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
  player: ActorId,
  activePlayer: ActorId | null,
  timeMs: number
) {
  const isActive = player === activePlayer && gameBoard.winner === null;
  ctx.btn.disabled = !isActive;

  const fraction = timeMs / TURN_TIME_MS;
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

function makeManaStrip(player: ActorId): {
  strip: HTMLElement;
  clockCtx: { btn: HTMLButtonElement; arc: SVGCircleElement; label: SVGTextElement };
} {
  const strip = document.createElement("div");
  strip.className = "mana-strip";
  strip.dataset["player"] = player;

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

// Player 2 bar — top
const { strip: strip1, clockCtx: clockBtn1 } = makeManaStrip(PLAYER_ACTORS[1]);
uiOverlay.appendChild(strip1);

// Player 1 bar — bottom
const { strip: strip0, clockCtx: clockBtn0 } = makeManaStrip(PLAYER_ACTORS[0]);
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
  const active = gameBoard.actorTurn;
  const mana = active ? (gameBoard.actors[active]?.mana ?? 0) : 0;
  if (mana === 0 || endTurnArmed) {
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
  if (gameBoard.winner === null && !restartArmed) {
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
  resetTurnClock();
  resetBoardCache();
  clearLog();
  svg.innerHTML = "";
  settingsOverlay.classList.remove("open");
  gameBoard = EMPTY_BOARD;
  shown = gameBoard;
  inputState = createInputState();
  render();
  playSetup();
});
settingsPanel.appendChild(restartBtn);

// End Turn in menu
const menuEndTurnBtn = document.createElement("button");
menuEndTurnBtn.className = "btn-end-turn";
menuEndTurnBtn.style.cssText = "width:100%; position:relative; overflow:hidden;";
menuEndTurnBtn.innerHTML = `<span>⏭ End Turn</span>`;
menuEndTurnBtn.addEventListener("click", () => {
  const active = gameBoard.actorTurn;
  const mana = active ? (gameBoard.actors[active]?.mana ?? 0) : 0;
  if (mana === 0 || endTurnArmed) {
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

function makeAIControls(player: ActorId) {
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
    if (aiEnabled[player] && gameBoard.actorTurn === player && gameBoard.winner === null) {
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

settingsPanel.appendChild(makeAIControls(PLAYER_ACTORS[0]));
settingsPanel.appendChild(makeAIControls(PLAYER_ACTORS[1]));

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

function appendLog(line: LogLine) {
  const modifier = line.event
    ? " event"
    : line.actor === PLAYER_ACTORS[0]
      ? " kingdom"
      : line.actor === PLAYER_ACTORS[1]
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
  renderBoard(svg, shown, inputState, undefined, config);
  renderStrips();
}

// --- Input + keyboard ---

attachInput(
  svg,
  getGame,
  getInput,
  {
    onInput,
    onAction: runAction,
    onPieceSelect: disarmOnAction,
    isLocked: () => playing,
  },
  config
);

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
playSetup();
