import { useGameStore } from "../stores/gameStore";
import "./ActionLog.css";

interface LogEntryView {
  offset?: number;
  by?: string;
  action?: { id?: string; piece?: { type?: string } };
}

function describeEntry(value: unknown): string {
  if (!value || typeof value !== "object") return "Game updated";
  const entry = value as LogEntryView;
  const id = entry.action?.id;
  const actor = entry.by === "0" ? "Game" : `Player ${entry.by ?? "?"}`;
  const piece = entry.action?.piece?.type;

  switch (id) {
    case "gameStart":
      return "Game started";
    case "pieceSpawn":
      return `${actor} deployed ${piece ?? "a piece"}`;
    case "walk":
      return `${actor} moved a piece`;
    case "endTurn":
      return `${actor} ended the turn`;
    case "manaCollect":
      return `${actor} collected mana`;
    case "manaSpawn":
      return "Mana appeared on the board";
    case "gameEnd":
      return `Game ended${entry.action?.id ? `: ${entry.action.id}` : ""}`;
    default:
      return id ? `${actor}: ${id}` : "Game updated";
  }
}

export function ActionLog() {
  const log = useGameStore((state) => state.log);
  const processed = useGameStore((state) => state.processed);

  const displayLog = log.slice(Math.max(0, processed - 10));

  return (
    <div className="actionLog">
      <h3>Action Log</h3>
      <div className="logContent">
        {displayLog.length === 0 ? (
          <p className="emptyLog">No actions yet</p>
        ) : (
          <ul className="logList">
            {displayLog.map((entry, idx) => {
              const logEntry = entry as LogEntryView;
              return (
                <li key={logEntry.offset ?? idx} className="logEntry">
                  {describeEntry(entry)}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
