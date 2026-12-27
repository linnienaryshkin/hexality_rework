import { useEffect, useState } from "react";
import { Outlet, useNavigate, useSearchParams } from "react-router-dom";
import type { CurrentUser } from "../components/SignIn";

export function RootLayout() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Check if already signed in
  useEffect(() => {
    const checkUser = async () => {
      try {
        const res = await fetch("http://localhost:3000/api/v1/me", {
          credentials: "include",
        });
        if (res.ok) {
          const userData = await res.json();
          setUser(userData);
        }
      } catch {
        // Not signed in
      } finally {
        setLoading(false);
      }
    };
    checkUser();
  }, []);

  // Redirect based on auth state
  useEffect(() => {
    if (loading) return;

    const currentPath = window.location.pathname;
    const gameId = searchParams.get("gameId");
    const invite = searchParams.get("invite");

    if (!user) {
      if (currentPath !== "/") {
        navigate("/");
      }
    } else {
      // User is signed in
      if (gameId) {
        // Let game page handle gameId
        if (currentPath !== "/game") {
          navigate("/game?gameId=" + gameId);
        }
      } else if (invite) {
        // Let game page handle invite
        if (currentPath !== "/game") {
          navigate("/game?invite=" + invite);
        }
      } else if (currentPath === "/") {
        // Redirect to lobby
        navigate("/lobby");
      }
    }
  }, [loading, user, navigate, searchParams]);

  return <Outlet context={{ user, setUser, loading }} />;
}
