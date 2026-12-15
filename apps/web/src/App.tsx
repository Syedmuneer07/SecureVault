import { lazy, Suspense } from "react";
import {
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import Login from "./pages/Login";

import Register from "./pages/Register";

import Dashboard from "./pages/Dashboard";

import VaultSetup from "./pages/VaultSetup";

import VaultUnlock from "./pages/VaultUnlock";

import ProtectedRoute from
  "./Components/ProtectedRoute";

import VaultSetupGuard from
  "./Components/VaultSetupGuard";

import VaultUnlockGuard from
  "./Components/VaultUnlockGuard";

import { useAuth } from "./context/AuthContext";

const Records = lazy(() => import("./pages/Records"));
const Documents = lazy(() => import("./pages/Documents"));

const VaultSetupRoute = () => {
  const { user } = useAuth();

  return (
    <VaultSetup
      key={user?.uid ?? "anonymous"}
    />
  );
};

const App = () => {
  return (
    <Routes>

      <Route
        path="/"
        element={
          <Navigate
            to="/dashboard"
            replace
          />
        }
      />

      {/* PUBLIC ROUTES */}

      <Route
        path="/login"
        element={<Login />}
      />

      <Route
        path="/register"
        element={<Register />}
      />

      {/* FIREBASE AUTHENTICATION REQUIRED */}

      <Route element={<ProtectedRoute />}>

        <Route
          path="/vault/setup"
          element={<VaultSetupRoute />}
        />

        {/* INITIALIZED VAULT REQUIRED */}

        <Route element={<VaultSetupGuard />}>

          <Route
            path="/vault/unlock"
            element={<VaultUnlock />}
          />

          {/* UNLOCKED VAULT REQUIRED */}

          <Route element={<VaultUnlockGuard />}>

            <Route
              path="/dashboard"
              element={<Dashboard />}
            />

            <Route path="/credentials" element={<Suspense fallback={<p>Loading passwords...</p>}><Records key="credentials" kind="credentials" /></Suspense>} />
            <Route path="/links" element={<Suspense fallback={<p>Loading links...</p>}><Records key="links" kind="links" /></Suspense>} />
            <Route path="/documents" element={<Suspense fallback={<p>Loading documents...</p>}><Documents /></Suspense>} />

            {/*
              Future protected routes:

              /settings
            */}

          </Route>

        </Route>

      </Route>

      <Route
        path="*"
        element={
          <Navigate
            to="/"
            replace
          />
        }
      />

    </Routes>
  );
};

export default App;