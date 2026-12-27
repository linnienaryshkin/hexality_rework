import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { RootLayout } from "./pages/RootLayout";
import { SignInPage } from "./pages/SignInPage";
import { LobbyPage } from "./pages/LobbyPage";
import { GamePage } from "./pages/GamePage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      {
        index: true,
        element: <SignInPage />,
      },
      {
        path: "lobby",
        element: <LobbyPage />,
      },
      {
        path: "game",
        element: <GamePage />,
      },
    ],
  },
]);

export function Router() {
  return <RouterProvider router={router} />;
}
