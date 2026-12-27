import { useEffect } from "react";
import { useGameStore } from "../stores/gameStore";
import "./Timer.css";

export function Timer() {
  const timeRemaining = useGameStore((state) => state.timeRemaining);
  const tick = useGameStore((state) => state.tick);

  useEffect(() => {
    if (timeRemaining <= 0) return;

    const interval = setInterval(() => {
      tick();
    }, 1000);

    return () => clearInterval(interval);
  }, [timeRemaining, tick]);

  const isWarning = timeRemaining <= 10;
  const isCritical = timeRemaining <= 5;

  return (
    <div className={`timer ${isWarning ? "warning" : ""} ${isCritical ? "critical" : ""}`}>
      <div className="timerLabel">Time</div>
      <div className="timerValue">{timeRemaining}s</div>
    </div>
  );
}
