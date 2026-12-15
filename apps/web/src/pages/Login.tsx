import { Brand, PasswordInput, Skeleton } from "../Components/UI";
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
        <label htmlFor="email">Email address</label>
        <input type="email" id="email" autoComplete="email" placeholder="you@example.com"
          value={email} onChange={e => setEmail(e.target.value)} required/>
        <PasswordInput label="Account password" value={password} change={setPassword}/>

        <button disabled={submitting}>
          {submitting ? "Logging in..." : "Sign in"}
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