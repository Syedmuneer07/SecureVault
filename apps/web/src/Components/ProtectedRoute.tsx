import { Skeleton } from "./UI";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const ProtectedRoute = () => {
  const { user, loading, syncError, logout } = useAuth();

  if (loading) {
    return <Skeleton/>;
  }

  if (syncError) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>Account synchronization failed</h2>

          <p>{syncError}</p>

          <button onClick={() => window.location.reload()}>
            Retry
          </button>

          <button onClick={() => void logout()}>
            Logout
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;