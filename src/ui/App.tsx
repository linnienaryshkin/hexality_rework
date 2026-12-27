import { ManaBar } from "./components/ManaBar";
import { Timer } from "./components/Timer";
import { Board } from "./components/Board";
import { ActionLog } from "./components/ActionLog";
import { GameOver } from "./components/GameOver";
import "./App.css";

export function App() {
  return (
    <div className="app">
      <div className="mainContainer">
        <div className="sidebarLeft">
          <ManaBar player={0} />
          <ActionLog />
        </div>
        <div className="boardContainer">
          <Board />
        </div>
        <div className="sidebarRight">
          <ManaBar player={1} />
          <Timer />
        </div>
      </div>
      <GameOver />
    </div>
  );
}
