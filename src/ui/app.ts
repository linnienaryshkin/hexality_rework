import { createInitialState, endTurn, applyAction } from "../engine/game";
import type { Action } from "../engine/game";
import { GameState } from "../engine/state";
import { renderBoard, renderHUD, resetBoardCache } from "./board";
import { attachInput, createInputState, InputState } from "./input";
import { pickAction, Difficulty } from "../ai/greedy";
import { playMove, playAttack, playEndTurn, playWin } from "./sound";

const PIECE_ICON: Record<string, string> = {
  pawn: "⚔️",
  scout: "🐴",
  warden: "🏹",
  king: "👑",
};
const PLAYER_LABEL = ["Kingdom", "Dominion"];
const PLAYER_COLOR = ["#b07aff", "#ff8c42"];

function describeAction(before: GameState, after: GameState, action: Action): string {
  const p = before.currentPlayer;
  const color = PLAYER_COLOR[p];
  const who = `<span style="color:${color}">${PLAYER_LABEL[p]}</span>`;

  if (action.kind === "end-turn") {
    return `${who} ended their turn`;
  }

  const fromPiece = before.board.get(`${action.from!.q},${action.from!.r}`);
  const pieceIcon = fromPiece ? PIECE_ICON[fromPiece.type] : "?";
  const toKey = `${action.to.q},${action.to.r}`;

  if (action.kind === "move") {
    if (after.winner === p) return `${who} ${pieceIcon} rescued the King! 🎉`;
    return `${who} ${pieceIcon} moved`;
  }

  // attack
  const killedPiece = before.board.get(toKey);
  const killedIcon = killedPiece ? PIECE_ICON[killedPiece.type] : "?";
  if (after.winner === p) return `${who} ${pieceIcon} destroyed last enemy — annihilation! 💀`;
  return `${who} ${pieceIcon} attacked ${killedIcon}`;
}

// Per-player AI flags and difficulty: index 0 = Kingdom (purple), index 1 = Dominion (orange)
const aiEnabled: [boolean, boolean] = [false, true];
const aiDifficulty: [Difficulty, Difficulty] = ["medium", "medium"];

let gameState: GameState = createInitialState();
let inputState: InputState = createInputState();
let prevState: GameState | undefined;
let lastAction: Action | null = null;
let aiThinkTimer: ReturnType<typeof setTimeout> | null = null;

// --- Auto-end-turn timer ---
// Fires 3 s after energy hits 0. Cancelled if player manually ends turn or spends energy.
let autoEndTimer: ReturnType<typeof setTimeout> | null = null;
let countdown: ReturnType<typeof setInterval> | null = null;
let countdownSecsLeft = 0;

function clearAutoEnd() {
  if (autoEndTimer) {
    clearTimeout(autoEndTimer);
    autoEndTimer = null;
  }
  if (countdown) {
    clearInterval(countdown);
    countdown = null;
  }
  countdownSecsLeft = 0;
  renderHUD(hud, gameState, null);
}

// --- AI ---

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

function startAutoEnd() {
  clearAutoEnd();
  countdownSecsLeft = 3;
  renderHUD(hud, gameState, countdownSecsLeft);

  countdown = setInterval(() => {
    countdownSecsLeft--;
    renderHUD(hud, gameState, countdownSecsLeft);
  }, 1000);

  autoEndTimer = setTimeout(() => {
    clearAutoEnd();
    doEndTurn();
  }, 3000);
}

function doEndTurn() {
  clearAutoEnd();
  lastAction = { kind: "end-turn", to: { q: 0, r: 0 } };
  onChange(endTurn(gameState), createInputState());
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
    const isEvent = gameState.winner !== null;
    appendLog(desc, p, isEvent);

    if (gameState.winner !== null) {
      playWin();
    } else if (lastAction.kind === "move") {
      playMove();
    } else if (lastAction.kind === "attack") {
      playAttack();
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

    if (gameState.energy[gameState.currentPlayer] === 0) {
      startAutoEnd();
    } else {
      clearAutoEnd();
    }
  }
}

function render() {
  renderBoard(svg, gameState, inputState, prevState);
  renderHUD(hud, gameState, autoEndTimer !== null ? countdownSecsLeft : null);

  endTurnBtn.disabled = gameState.winner !== null;

  if (gameState.winner !== null) {
    clearAutoEnd();
    const isKingdom = gameState.winner === 0;
    winBanner.innerHTML = isKingdom
      ? `⚜️ <strong>Kingdom</strong> prevails — the king is free!`
      : `☠️ <strong>Dominion</strong> prevails — the king is free!`;
    winBanner.style.display = "block";
  } else {
    winBanner.style.display = "";
  }
}

// --- DOM setup ---

// ── Two-column wrapper ─────────────────────────────────────────────────────
const layout = document.createElement("div");
layout.className = "layout";
document.body.appendChild(layout);

// ── Sidebar — appended first so it appears on the left ────────────────────
const sidebar = document.createElement("div");
sidebar.className = "sidebar";
layout.appendChild(sidebar);

const header = document.createElement("div");
header.className = "sidebar-header";
header.innerHTML = `
  <div style="font-size:1.5rem; letter-spacing:.14em; color:#f5c842; text-shadow:0 0 18px #f5c84270, 0 0 40px #f5c84230;">⚔ Hexality ⚔</div>
  <div style="font-size:.71rem; color:#6a5838; letter-spacing:.08em; margin-top:4px;">Rescue your king. Destroy your foe.</div>
  <a href="https://github.com/linnienaryshkin/hexality_rework" target="_blank" rel="noopener"
     style="display:inline-block; margin-top:8px; font-size:.68rem; color:#4a3820; text-decoration:none; letter-spacing:.04em; opacity:.7;">
    ⌥ GitHub
  </a>
`;
sidebar.appendChild(header);

// ── Board column ───────────────────────────────────────────────────────────
const boardCol = document.createElement("div");
boardCol.className = "board-col";
layout.appendChild(boardCol);

const hud = document.createElement("div");
hud.className = "hud";
boardCol.appendChild(hud);

const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
svg.style.cssText = "width:100%; touch-action:none;";
boardCol.appendChild(svg);

// board controls row
const controls = document.createElement("div");
controls.style.cssText =
  "margin-top:14px; display:flex; gap:10px; align-items:center; flex-wrap:wrap; justify-content:center;";
boardCol.appendChild(controls);

const endTurnBtn = document.createElement("button");
endTurnBtn.textContent = "⏭ End Turn [Space]";
endTurnBtn.className = "btn-end-turn";
endTurnBtn.addEventListener("click", () => {
  if (gameState.energy[gameState.currentPlayer] > 0) {
    if (!confirm("You still have mana left. End your turn anyway?")) return;
  }
  doEndTurn();
});
controls.appendChild(endTurnBtn);

const winBanner = document.createElement("div");
winBanner.className = "win-banner";
boardCol.appendChild(winBanner);

// ── Sidebar sections ───────────────────────────────────────────────────────
function sideSection(title: string): HTMLDivElement {
  const box = document.createElement("div");
  box.className = "side-section";
  const h = document.createElement("div");
  h.className = "side-section-title";
  h.textContent = title;
  box.appendChild(h);
  return box;
}

// — New Game button ——————————————————————————————————————————————————————
const restartBtn = document.createElement("button");
restartBtn.textContent = "↺ New Game";
restartBtn.className = "btn-new-game";
restartBtn.addEventListener("click", () => {
  if (aiThinkTimer) {
    clearTimeout(aiThinkTimer);
    aiThinkTimer = null;
  }
  clearAutoEnd();
  resetBoardCache();
  clearLog();
  svg.innerHTML = "";
  prevState = undefined;
  onChange(createInitialState(), createInputState());
});
sidebar.appendChild(restartBtn);

// — AI controls ——————————————————————————————————————————————————————————
const aiBox = sideSection("AI Players");
sidebar.appendChild(aiBox);

function makeAIControls(player: 0 | 1, label: string, color: string) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex; flex-direction:column; gap:5px; margin-bottom:10px;";

  const btn = document.createElement("button");
  btn.className = "btn-ai";
  btn.style.cssText = `color:${color}; border-color:${color};`;

  function refreshBtn() {
    btn.textContent = `🤖 ${label}: ${aiEnabled[player] ? "ON" : "OFF"}`;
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
        const dd = difficulties[i];
        (b as HTMLButtonElement).style.opacity = dd === d ? "1" : "0.28";
        (b as HTMLButtonElement).style.fontWeight = dd === d ? "bold" : "normal";
      });
    });
    refreshDiff();
    diffWrap.appendChild(db);
  }

  wrap.appendChild(diffWrap);
  return wrap;
}

aiBox.appendChild(makeAIControls(0, "⚜️ Kingdom", "#b07aff"));
aiBox.appendChild(makeAIControls(1, "☠️ Dominion", "#ff8c42"));

// — Turn log ————————————————————————————————————————————————————————————
const logBox = sideSection("Turn Log");
logBox.className += " log-box";
sidebar.appendChild(logBox);

const turnLog = document.createElement("div");
turnLog.className = "turn-log";
logBox.appendChild(turnLog);

function appendLog(text: string, player?: number, isEvent?: boolean) {
  const line = document.createElement("div");
  line.className =
    "log-line" + (isEvent ? " event" : player === 0 ? " kingdom" : player === 1 ? " dominion" : "");
  line.innerHTML = text;
  turnLog.appendChild(line);
  turnLog.scrollTop = turnLog.scrollHeight;
}

function clearLog() {
  turnLog.innerHTML = "";
}

// — Legend ——————————————————————————————————————————————————————————————
const legendBox = sideSection("Pieces");
sidebar.appendChild(legendBox);

const legendRows: [string, string, string][] = [
  ["⚔️", "Pawn", "mv 1 · atk adj · 1/1"],
  ["🐴", "Scout", "mv 3 · no atk · 1"],
  ["🏹", "Warden", "mv 1 · rng 2 · 2/2"],
  ["👑", "King", "mv 1 · no atk · 3"],
  ["🌿", "Swamp", "+1 step to enter"],
  ["🪨", "Stone", "impassable"],
];
for (const [icon, name, stat] of legendRows) {
  const row = document.createElement("div");
  row.className = "legend-row";
  row.innerHTML = `<span class="legend-icon">${icon}</span><span>${name}</span><span class="legend-stat">${stat}</span>`;
  legendBox.appendChild(row);
}

const legendNote = document.createElement("div");
legendNote.style.cssText = "margin-top:8px; font-size:.66rem; color:#3a2a12; line-height:1.7;";
legendNote.innerHTML = "Same piece again → ×2, ×3… cost<br>Win: reach king · or annihilate";
legendBox.appendChild(legendNote);

attachInput(svg, getGame, getInput, onChange);

document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !e.repeat) {
    e.preventDefault();
    if (gameState.energy[gameState.currentPlayer] > 0) {
      if (!confirm("You still have mana left. End your turn anyway?")) return;
    }
    doEndTurn();
  }
});

render();
