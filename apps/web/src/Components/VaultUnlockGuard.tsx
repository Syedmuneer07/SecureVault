import {
    Navigate,
    Outlet,
  } from "react-router-dom";
  
  import { useVault } from "../context/VaultContext";
  
  const VaultUnlockGuard = () => {
    const { isUnlocked } = useVault();
  
    if (!isUnlocked) {
      return (
        <Navigate
          to="/vault/unlock"
          replace
        />
      );
    }
  
    return <Outlet />;
  };
  
  export default VaultUnlockGuard;