import { key } from "../engine/hex";
import type { Hex } from "../engine/hex";
import { PIECE_DEFS } from "../engine/pieces";
import type { PlayerId } from "../engine/pieces";
import { ACTIONS } from "../engine/game";
import type { WinReason } from "../engine/state";
import type { Frame } from "./playback";

export const PLAYER_LABEL = ["⚜️ Kingdom", "☠️ Dominion"];
export const PLAYER_COLOR = ["#9c6fff", "#ff8c42"];

/** One line of the Action Log, in the full (menu) and compact (sidebar strip) forms. */
export interface LogLine {
  html: string;
  compact: string;
  player?: PlayerId;
  /** Highlighted line: game events rather than something a player did. */
  event: boolean;
}

const hexLabel = (h: Hex) => `(${h.q},${h.r})`;
const who = (p: PlayerId) => `<span style="color:${PLAYER_COLOR[p]}">${PLAYER_LABEL[p]}</span>`;

export function describeEndTurn(player: PlayerId): LogLine {
  return { html: `${who(player)} ended their turn`, compact: "— end turn", player, event: false };
}

/** The log line for one applied Action, or null for Actions that aren't worth a line (setup). */
export function describeFrame(frame: Frame): LogLine | null {
  const a = frame.action;
  switch (a.id) {
    case "endTurn":
      return null;

    case "gameEnd":
      return describeWin(a.winner, a.reason);

    case "gameStart":
      return { html: "Game starts", compact: "⚔ game starts", event: true };

    case "pieceSpawn": {
      const icon = PIECE_DEFS[a.piece.type].icon;
      return {
        html: `${who(a.piece.owner)} ${icon} appeared at ${hexLabel(a.hex)}`,
        compact: `${icon} appeared`,
        player: a.piece.owner,
        event: true,
      };
    }

    case "jump": {
      const piece = frame.board.pieces.get(key(a.to));
      if (!piece) return null;
      const icon = PIECE_DEFS[piece.type].icon;
      return {
        html: `${who(piece.owner)} ${icon} jumped ${hexLabel(a.from)} → ${hexLabel(a.to)} ☄️`,
        compact: `${icon} ☄️ jumped`,
        player: piece.owner,
        event: false,
      };
    }

    case "manaSpawn":
      return {
        html: `🔷 Mana pickup appeared at ${hexLabel(a.hex)}`,
        compact: "🔷 pickup appeared",
        event: true,
      };

    case "manaCollect":
      return {
        html: `${who(a.owner)} 🔷 collected the mana pickup`,
        compact: "🔷 collected",
        player: a.owner,
        event: true,
      };

    default: {
      // A targeted ability: the caster stood on `from` before it resolved
      const caster = frame.before.pieces.get(key(a.from));
      if (!caster) return null;
      const icon = PIECE_DEFS[caster.type].icon;
      const label = ACTIONS[a.id].label.toLowerCase();
      const dest =
        a.id === "walk" || a.id === "fly"
          ? ` ${hexLabel(a.from)} → ${hexLabel(a.to)}`
          : ` ${hexLabel(a.to)}`;
      return {
        html: `${who(caster.owner)} ${icon} ${label}${dest}`,
        compact: `${icon} ${label}`,
        player: caster.owner,
        event: false,
      };
    }
  }
}

/** The line for the Action after which the game ended: a king was killed, or a king reached the Crown. */
export function describeWin(winner: PlayerId, reason: WinReason | null): LogLine {
  const crown = reason === "crown";
  if (reason === "annihilation") {
    return {
      html: `${who(winner)} wins — Annihilation! 💀`,
      compact: "💀 annihilation!",
      event: true,
    };
  }
  return {
    html: crown
      ? `${who(winner)} king reached the center — Crown victory! 👑`
      : `${who(winner)} wins — Regicide! ⚔️`,
    compact: crown ? "👑 crown!" : "⚔️ regicide!",
    event: true,
  };
}
