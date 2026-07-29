import { createInitialState, endTurn, applyAction } from "../engine/game";
import { GameState } from "../engine/state";
import { renderBoard, renderHUD, resetBoardCache } from "./board";
import { attachInput, createInputState, InputState } from "./input";
import { pickAction, Difficulty } from "../ai/greedy";

// Per-player AI flags and difficulty: index 0 = Kingdom (purple), index 1 = Dominion (orange)
const aiEnabled: [boolean, boolean]       = [false, true];
const aiDifficulty: [Difficulty, Difficulty] = ["easy", "easy"];

let gameState: GameState = createInitialState();
let inputState: InputState = createInputState();
let prevState: GameState | undefined;
let aiThinkTimer: ReturnType<typeof setTimeout> | null = null;

// --- Auto-end-turn timer ---
// Fires 3 s after energy hits 0. Cancelled if player manually ends turn or spends energy.
let autoEndTimer: ReturnType<typeof setTimeout> | null = null;
let countdown: ReturnType<typeof setInterval> | null = null;
let countdownSecsLeft = 0;

function clearAutoEnd() {
  if (autoEndTimer) { clearTimeout(autoEndTimer);  autoEndTimer = null; }
  if (countdown)    { clearInterval(countdown);    countdown = null; }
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
  onChange(endTurn(gameState), createInputState());
}

function getGame() { return gameState; }
function getInput() { return inputState; }

function onChange(newGame: GameState, newInput: InputState, gameChanged = true) {
  prevState = gameState;
  gameState = newGame;
  inputState = newInput;
  render();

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
    winBanner.style.display = "none";
  }
}

// --- DOM setup ---

document.body.style.cssText =
  "margin:0; background:#1a0e05; color:#e8d5b0; font-family:'Georgia',serif; display:flex; flex-direction:column; align-items:center; min-height:100vh; padding:16px; box-sizing:border-box;";

const title = document.createElement("h1");
title.textContent = "⚔ Hexality ⚔";
title.style.cssText = "margin:0 0 4px; font-size:1.6rem; letter-spacing:.12em; color:#f5c842; text-shadow: 0 0 12px #f5c84266;";
document.body.appendChild(title);

const subtitle = document.createElement("div");
subtitle.textContent = "Rescue your king. Destroy your foe.";
subtitle.style.cssText = "margin-bottom:14px; font-size:.8rem; color:#8a7a6a; letter-spacing:.08em;";
document.body.appendChild(subtitle);

const hud = document.createElement("div");
hud.style.cssText = "margin-bottom:12px; font-size:.95rem; min-height:1.4em;";
document.body.appendChild(hud);

const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
svg.style.cssText = "width:100%; max-width:600px; touch-action:none;";
document.body.appendChild(svg);

const controls = document.createElement("div");
controls.style.cssText = "margin-top:14px; display:flex; gap:12px; align-items:center;";
document.body.appendChild(controls);

const endTurnBtn = document.createElement("button");
endTurnBtn.textContent = "⏭ End Turn [Space]";
endTurnBtn.style.cssText =
  "padding:8px 24px; background:#3a2005; color:#f5c842; border:1px solid #f5c842; border-radius:4px; font-size:.9rem; cursor:pointer; font-family:inherit;";
endTurnBtn.addEventListener("click", () => {
  if (gameState.energy[gameState.currentPlayer] > 0) {
    if (!confirm("You still have mana left. End your turn anyway?")) return;
  }
  doEndTurn();
});
controls.appendChild(endTurnBtn);

const restartBtn = document.createElement("button");
restartBtn.textContent = "↺ New Game";
restartBtn.style.cssText =
  "padding:8px 24px; background:#2a1a0a; color:#e8d5b0; border:1px solid #6b4c2a; border-radius:4px; font-size:.9rem; cursor:pointer; font-family:inherit;";
restartBtn.addEventListener("click", () => {
  if (aiThinkTimer) { clearTimeout(aiThinkTimer); aiThinkTimer = null; }
  clearAutoEnd();
  resetBoardCache();
  svg.innerHTML = "";
  prevState = undefined;
  onChange(createInitialState(), createInputState());
});
controls.appendChild(restartBtn);

function makeAIControls(player: 0 | 1, label: string, color: string) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex; flex-direction:column; align-items:center; gap:4px;";

  const btn = document.createElement("button");
  btn.style.cssText =
    `padding:6px 12px; background:#2a1a0a; color:${color}; border:1px solid ${color}; border-radius:4px; font-size:.82rem; cursor:pointer; font-family:inherit; width:100%;`;

  function refreshBtn() {
    btn.textContent = `🤖 ${label}: ${aiEnabled[player] ? "ON" : "OFF"}`;
    btn.style.opacity = aiEnabled[player] ? "1" : "0.45";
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
  diffWrap.style.cssText = "display:flex; gap:3px;";

  for (const d of difficulties) {
    const db = document.createElement("button");
    db.textContent = d;
    db.style.cssText =
      `padding:3px 8px; background:#2a1a0a; color:${color}; border:1px solid ${color}; border-radius:3px; font-size:.72rem; cursor:pointer; font-family:inherit; text-transform:capitalize;`;
    function refreshDiff() {
      db.style.opacity   = aiDifficulty[player] === d ? "1"    : "0.35";
      db.style.fontWeight = aiDifficulty[player] === d ? "bold" : "normal";
    }
    db.addEventListener("click", () => {
      aiDifficulty[player] = d;
      diffWrap.querySelectorAll("button").forEach((b, i) => {
        const dd = difficulties[i];
        (b as HTMLButtonElement).style.opacity    = dd === d ? "1"    : "0.35";
        (b as HTMLButtonElement).style.fontWeight = dd === d ? "bold" : "normal";
      });
    });
    refreshDiff();
    diffWrap.appendChild(db);
  }

  wrap.appendChild(diffWrap);
  return wrap;
}

controls.appendChild(makeAIControls(0, "⚜️ Kingdom", "#b07aff"));
controls.appendChild(makeAIControls(1, "☠️ Dominion", "#ff8c42"));

const winBanner = document.createElement("div");
winBanner.style.cssText =
  "margin-top:14px; padding:10px 28px; background:#3a2005; border:1px solid #f5c842; border-radius:4px; font-size:1.1rem; display:none; color:#f5c842; text-align:center;";
document.body.appendChild(winBanner);

const legend = document.createElement("div");
legend.style.cssText = "margin-top:22px; font-size:.75rem; color:#6b5a3a; text-align:center; line-height:1.9;";
legend.innerHTML = `
  <strong style="color:#8a7a6a">⚜️ Kingdom (purple) &nbsp;/&nbsp; ☠️ Dominion (orange)</strong><br>
  ⚔️ Pawn — move 1, attack adj &nbsp;·&nbsp; cost 1/1<br>
  🐴 Scout — move 3, no attack &nbsp;·&nbsp; cost 1<br>
  🏹 Warden — move 1, attack range 2 &nbsp;·&nbsp; cost 2/2<br>
  👑 King — move 1, can't attack &nbsp;·&nbsp; cost 3 &nbsp;·&nbsp; starts captured in enemy backline<br>
  <br>
  Using same piece again this turn costs ×2, ×3…<br>
  Turn ends automatically 3 s after mana runs out.<br>
  <br>
  <strong style="color:#8a7a6a">Win by</strong>: reaching your captured king &nbsp;·&nbsp; or destroying all enemy pieces
`;
document.body.appendChild(legend);

attachInput(svg, getGame, getInput, onChange);

document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && !e.repeat) { e.preventDefault(); doEndTurn(); }
});

render();
