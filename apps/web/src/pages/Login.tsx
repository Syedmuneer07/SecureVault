import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const Login = () => {
  const { login, user, loading,syncError,logout } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      setSubmitting(true);
      await login(email.trim(), password);
    } catch {
      setError("Invalid email or password");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p>Loading...</p>;
  
  // Handle MongoDB synchronization failure
  if (syncError) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h2>Account synchronization failed</h2>

          <p className="error">{syncError}</p>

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


  if (user) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return (
    <div className="auth-container">
      <form className="auth-card" onSubmit={handleLogin}>
        <h1>SecureVault</h1>
        <h2>Welcome Back</h2>

        {error && <p className="error">{error}</p>}

        <input
          type="email"
          placeholder="Email address"
          aria-label="Email address"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password"
          aria-label="Password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button disabled={submitting}>
          {submitting ? "Logging in..." : "Login"}
        </button>

        <p>
          Don't have an account?{" "}
          <Link to="/register">Register</Link>
        </p>
      </form>
    </div>
  );
};

export default Login;