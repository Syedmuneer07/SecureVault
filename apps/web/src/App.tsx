import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ProtectedRoute from "./Components/ProtectedRoute";
import VaultSetupGuard from "./Components/VaultSetupGuard";
import VaultUnlockGuard from "./Components/VaultUnlockGuard";
import { Skeleton } from "./Components/UI";
import { useAuth } from "./context/AuthContext";

const AppShell = lazy(() => import("./Components/AppShell"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Records = lazy(() => import("./pages/Records"));
const Documents = lazy(() => import("./pages/Documents"));
const Settings = lazy(() => import("./pages/Settings"));
const VaultSetup = lazy(() => import("./pages/VaultSetup"));
const VaultUnlock = lazy(() => import("./pages/VaultUnlock"));

export default function App() {
  const { user } = useAuth();
  return <Suspense fallback={<Skeleton/>}>
    <Routes>
      <Route path="/login" element={<Login/>}/>
      <Route path="/register" element={<Register/>}/>
      <Route element={<ProtectedRoute/>}>
        <Route path="/vault/setup" element={<VaultSetup key={user?.uid ?? "anonymous"}/>}/>
        <Route element={<VaultSetupGuard/>}>
          <Route path="/vault/unlock" element={<VaultUnlock/>}/>
          <Route element={<VaultUnlockGuard/>}>
            <Route element={<AppShell/>}>
              <Route path="/dashboard" element={<Dashboard/>}/>
              <Route path="/credentials" element={<Records key="credentials" kind="credentials"/>}/>
              <Route path="/links" element={<Records key="links" kind="links"/>}/>
              <Route path="/favourites" element={<Records key="favourites" kind="links" favourites/>}/>
              <Route path="/documents" element={<Documents/>}/>
              <Route path="/settings" element={<Settings/>}/>
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
    </Routes>
  </Suspense>;
}
