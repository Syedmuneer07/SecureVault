import { useState } from "react";

import {
  ShieldCheck,
  LockKeyhole,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import { apiRequest } from "../lib/api";

const Dashboard = () => {
  const { user, logout } = useAuth();

  const [apiResponse, setApiResponse] =
    useState("");

  const [error, setError] = useState("");

  const testBackend = async () => {
    setError("");

    try {
      const data = await apiRequest("/me");

      setApiResponse(
        JSON.stringify(data, null, 2)
      );
    } catch {
      setApiResponse("");

      setError(
        "Unable to connect to protected API"
      );
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      setError("Unable to log out");
    }
  };

  return (
    <div className="dashboard">

      <ShieldCheck size={40} />

      <h1>SecureVault Dashboard</h1>

      <h3>Welcome!</h3>

      <p>Email: {user?.email}</p>

      <p>User ID: {user?.uid}</p>

      <div className="vault-info">

        <LockKeyhole size={24} />

        <div>
          <strong>Vault initialized</strong>

          <p>
            Your encryption configuration is ready.
            Your vault is currently locked.
          </p>
        </div>

      </div>

      <button onClick={testBackend}>
        Test Protected API
      </button>

      {error && (
        <p className="error">{error}</p>
      )}

      {apiResponse && (
        <pre>{apiResponse}</pre>
      )}

      <button onClick={handleLogout}>
        Logout
      </button>

    </div>
  );
};

export default Dashboard;