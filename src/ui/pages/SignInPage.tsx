import { useOutletContext, useNavigate } from "react-router-dom";
import type { CurrentUser } from "../components/SignIn";
import { SignIn } from "../components/SignIn";

interface RootLayoutContext {
  user: CurrentUser | null;
  setUser: (user: CurrentUser) => void;
  loading: boolean;
}

export function SignInPage() {
  const { setUser } = useOutletContext<RootLayoutContext>();
  const navigate = useNavigate();

  const handleSignIn = (user: CurrentUser) => {
    setUser(user);
    navigate("/lobby");
  };

  return <SignIn onSignIn={handleSignIn} />;
}
