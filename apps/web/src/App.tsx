import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import VaultSetup from "./pages/VaultSetup";

import ProtectedRoute from
  "./Components/ProtectedRoute";

import VaultSetupGuard from
  "./Components/VaultSetupGuard";

import { useAuth } from "./context/AuthContext";

// Remount setup when the authenticated
// account changes to discard old setup state.
const VaultSetupRoute = () => {
  const { user } = useAuth();

  return (
    <VaultSetup key={user?.uid ?? "anonymous"} />
  );
};

const App = () => {
  return (
    <Routes>

      <Route
        path="/"
        element={
          <Navigate to="/dashboard" replace />
        }
      />

      <Route
        path="/login"
        element={<Login />}
      />

      <Route
        path="/register"
        element={<Register />}
      />

      {/* Firebase authenticated routes */}

      <Route element={<ProtectedRoute />}>

        {/* Vault setup does not require
            an initialized vault */}

        <Route
          path="/vault/setup"
          element={<VaultSetupRoute />}
        />

        {/* Routes requiring initialized vault */}

        <Route element={<VaultSetupGuard />}>

          <Route
            path="/dashboard"
            element={<Dashboard />}
          />

        </Route>

      </Route>

      <Route
        path="*"
        element={<Navigate to="/" replace />}
      />

    </Routes>
  );
};

export default App;