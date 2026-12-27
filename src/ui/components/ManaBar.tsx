import { useGameStore } from "../stores/gameStore";
import "./ManaBar.css";

interface ManaBarProps {
  player: 0 | 1;
}

export function ManaBar({ player }: ManaBarProps) {
  const mana = useGameStore((state) => state.mana[player]);
  const maxMana = useGameStore((state) => state.maxMana[player]);
  const currentPlayer = useGameStore((state) => state.currentPlayer);

  const isActive = currentPlayer === player;

  return (
    <div className={`manaBar ${isActive ? "active" : ""}`}>
      <h3>Player {player + 1}</h3>
      <div className="manaDisplay">
        <span className="manaCurrent">{mana}</span>
        <span className="manaSeparator">/</span>
        <span className="manaMax">{maxMana}</span>
      </div>
    </div>
  );
}
