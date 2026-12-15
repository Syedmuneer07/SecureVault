import { Skeleton } from "./UI";
import {
    useEffect,
    useState,
  } from "react";
  
  import {
    Navigate,
    Outlet,
  } from "react-router-dom";
  
  import { useAuth } from "../context/AuthContext";
  
  import {
    fetchVaultStatus,
  } from "../services/vault.service";
  
  type Status =
    | "loading"
    | "initialized"
    | "uninitialized"
    | "error";
  
  const VaultSetupGuard = () => {
    const { user } = useAuth();
  
    const [status, setStatus] =
      useState<Status>("loading");
  
    const [checkedUid, setCheckedUid] =
      useState<string | null>(null);
  
    const [retry, setRetry] = useState(0);
  
    const uid = user?.uid;
  
    useEffect(() => {
      if (!uid) return;
  
      const controller = new AbortController();
  
      let active = true;
  
      setStatus("loading");
  
      const checkVault = async () => {
        try {
          const response = await fetchVaultStatus(
            uid,
            controller.signal
          );
  
          if (!active) return;
  
          setCheckedUid(uid);
  
          setStatus(
            response.vaultInitialized
              ? "initialized"
              : "uninitialized"
          );
        } catch {
          if (!active) return;
  
          setCheckedUid(uid);
          setStatus("error");
        }
      };
  
      void checkVault();
  
      return () => {
        active = false;
        controller.abort();
      };
    }, [uid, retry]);
  
    if (!user) {
      return <Navigate to="/login" replace />;
    }
  
    if (
      status === "loading" ||
      checkedUid !== uid
    ) {
      return <Skeleton/>;
    }
  
    if (status === "error") {
      return (
        <div className="auth-card">
          <h2>Unable to check vault status</h2>
  
          <button
            onClick={() =>
              setRetry((previous) => previous + 1)
            }
          >
            Retry
          </button>
        </div>
      );
    }
  
    if (status === "uninitialized") {
      return (
        <Navigate to="/vault/setup" replace />
      );
    }
  
    return <Outlet />;
  };
  
  export default VaultSetupGuard;