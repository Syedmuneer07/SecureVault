import { GoogleButton } from "../Components/GoogleButton";
import { Brand, PasswordInput, Skeleton } from "../Components/UI";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const Login = () => {
  const { login, user, loading, syncError, logout, pending } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError("");

    try {
      await login(email.trim(), password);
    } catch {
      setError("Invalid email or password");
    }
  };

  if (loading) return <Skeleton/>;
  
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
        <Brand/>
        <p>Your digital life. Privately secured.</p>
        <h1>Welcome back</h1>
        {error && <p role="alert">{error}</p>}
        <GoogleButton onError={setError}/>
        <label htmlFor="email">Email address</label>
        <input type="email" id="email" autoComplete="email" placeholder="you@example.com"
          value={email} onChange={e => setEmail(e.target.value)} required/>
        <PasswordInput label="Account password" value={password} change={setPassword}/>

        <button disabled={!!pending}>
          {pending === "password" ? "Logging in..." : "Sign in"}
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