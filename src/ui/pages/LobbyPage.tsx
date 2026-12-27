import { useOutletContext } from "react-router-dom";
import type { CurrentUser } from "../components/SignIn";
import { GameLobby } from "../components/GameLobby";

interface RootLayoutContext {
  user: CurrentUser | null;
  setUser: (user: CurrentUser) => void;
  loading: boolean;
}

export function LobbyPage() {
  const { user } = useOutletContext<RootLayoutContext>();

  if (!user) {
    return null;
  }

  return <GameLobby user={user} />;
}
