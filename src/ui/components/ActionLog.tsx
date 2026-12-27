import { useGameStore } from "../stores/gameStore";
import "./ActionLog.css";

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
            {displayLog.map((entry, idx) => (
              <li key={idx} className="logEntry">
                {JSON.stringify(entry)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
