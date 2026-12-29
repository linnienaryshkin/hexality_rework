import { useEffect, useState } from "react";
import { useGameStore } from "../stores/gameStore";
import { useAPIStore } from "../stores/apiStore";
import "./Timer.css";

export function Timer() {
  const timeRemaining = useGameStore((state) => state.timeRemaining);
  const tick = useGameStore((state) => state.tick);
  const phase = useGameStore((state) => state.board?.phase);
  const offset = useAPIStore((state) => state.offset);
  const postAction = useAPIStore((state) => state.postAction);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (timeRemaining <= 0) return;

    const interval = setInterval(() => {
      tick();
    }, 1000);

    return () => clearInterval(interval);
  }, [timeRemaining, tick]);

  const isWarning = timeRemaining <= 10;
  const isCritical = timeRemaining <= 5;

  const handleEndTurn = async () => {
    if (submitting || phase !== "playing") return;
    setSubmitting(true);
    try {
      await postAction({ id: "endTurn" }, offset);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`timer ${isWarning ? "warning" : ""} ${isCritical ? "critical" : ""}`}>
      <div className="timerLabel">Time</div>
      <div className="timerValue">{timeRemaining}s</div>
      <button
        className="endTurnButton"
        onClick={handleEndTurn}
        disabled={phase !== "playing" || submitting}
      >
        {submitting ? "Ending…" : "End Turn"}
      </button>
    </div>
  );
}
