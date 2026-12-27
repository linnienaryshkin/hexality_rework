import { ACTIONS, PLAYER_ACTORS } from "../engine/game";
import type { Hex } from "../engine/hex";
import type { ActorId } from "../engine/model";
import { PIECE_DEFS } from "../engine/pieces";
import type { Frame } from "./playback";

export const PLAYER_LABEL: Record<ActorId, string> = {
  [PLAYER_ACTORS[0]]: "⚜️ Kingdom",
  [PLAYER_ACTORS[1]]: "☠️ Dominion",
};

export const PLAYER_COLOR: Record<ActorId, string> = {
  [PLAYER_ACTORS[0]]: "#9c6fff",
  [PLAYER_ACTORS[1]]: "#ff8c42",
};

export interface LogLine {
  html: string;
  compact: string;
  actor?: ActorId;
  event: boolean;
}

const hexLabel = (h: Hex) => `(${h.q},${h.r})`;
const who = (actor: ActorId) =>
  `<span style="color:${PLAYER_COLOR[actor] ?? "#fff"}">${PLAYER_LABEL[actor] ?? actor}</span>`;

export function describeEndTurn(actor: ActorId): LogLine {
  return {
    html: `${who(actor)} ended their turn`,
    compact: "— end turn",
    actor,
    event: false,
  };
}

export function describeFrame(frame: Frame): LogLine | null {
  const a = frame.entry.action;
  switch (a.id) {
    case "endTurn":
    case "cellSpawn":
      return null;

    case "gameEnd":
      return describeWin(a.winner, a.comment);

    case "gameStart":
      return { html: "Game starts", compact: "⚔ game starts", event: true };

    case "pieceSpawn": {
      if (a.piece.type === "mana") {
        return {
          html: `🔷 Mana pickup appeared at ${hexLabel(a.piece.hex)}`,
          compact: "🔷 pickup appeared",
          event: true,
        };
      }
      const icon = PIECE_DEFS[a.piece.type].icon;
      return {
        html: `${who(a.piece.owner)} ${icon} appeared at ${hexLabel(a.piece.hex)}`,
        compact: `${icon} appeared`,
        actor: a.piece.owner,
        event: true,
      };
    }

    case "jump": {
      const piece = frame.board.pieces[a.pieceId];
      if (!piece || piece.type === "mana") return null;
      const icon = PIECE_DEFS[piece.type].icon;
      return {
        html: `${who(piece.owner)} ${icon} jumped ${hexLabel(a.from)} → ${hexLabel(a.to)} ☄️`,
        compact: `${icon} ☄️ jumped`,
        actor: piece.owner,
        event: false,
      };
    }

    case "manaCollect":
      return {
        html: `${who(a.actor)} 🔷 collected the mana pickup`,
        compact: "🔷 collected",
        actor: a.actor,
        event: true,
      };

    case "resign":
      return {
        html: `${who(frame.entry.by)} resigned`,
        compact: "🏳 resigned",
        actor: frame.entry.by,
        event: true,
      };

    case "timeout":
      return {
        html: `${who(a.actor)} timed out`,
        compact: "⌛ timeout",
        actor: a.actor,
        event: true,
      };

    default: {
      const caster = Object.values(frame.before.pieces).find(
        (p) => p.type !== "mana" && p.hex.q === a.from.q && p.hex.r === a.from.r
      );
      if (!caster || caster.type === "mana") return null;
      const icon = PIECE_DEFS[caster.type].icon;
      const label = ACTIONS[a.id].label.toLowerCase();
      const dest =
        a.id === "walk" || a.id === "fly"
          ? ` ${hexLabel(a.from)} → ${hexLabel(a.to)}`
          : ` ${hexLabel(a.to)}`;
      return {
        html: `${who(caster.owner)} ${icon} ${label}${dest}`,
        compact: `${icon} ${label}`,
        actor: caster.owner,
        event: false,
      };
    }
  }
}

export function describeWin(winner: ActorId | null, comment: string): LogLine {
  if (!winner) {
    return { html: `Draw — ${comment}`, compact: `draw`, event: true };
  }
  if (comment === "annihilation") {
    return {
      html: `${who(winner)} wins — Annihilation! 💀`,
      compact: "💀 annihilation!",
      event: true,
    };
  }
  if (comment === "crown") {
    return {
      html: `${who(winner)} king reached the center — Crown victory! 👑`,
      compact: "👑 crown!",
      event: true,
    };
  }
  return {
    html: `${who(winner)} wins — ${comment}! ⚔️`,
    compact: `⚔️ ${comment}!`,
    event: true,
  };
}
