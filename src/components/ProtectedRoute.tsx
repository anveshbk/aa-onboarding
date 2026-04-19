import { Navigate, useLocation } from "react-router-dom";
import { isAuthenticated } from "@/lib/auth";

type ProtectedRouteProps = {
  children: React.ReactNode;
};

// Synchronous auth gate. Renders the redirect before any protected UI mounts,
// preventing sensitive content from flashing on screen.
// NOTE: this is a client-side UX gate only. Enforcement must happen server-side.
const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const location = useLocation();

  if (!isAuthenticated()) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
