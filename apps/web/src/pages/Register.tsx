import { GoogleButton } from "../Components/GoogleButton";
import { Brand, PasswordInput, Skeleton } from "../Components/UI";
import { lazy, Suspense } from "react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const Strength = lazy(() => import("../Components/PasswordStrength"));

const Register = () => {
  const { register, user, loading, syncError, logout, pending } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [error, setError] = useState("");

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters");
      return;
    }

    try {
      await register(email.trim(), password);
    } catch {
      setError("Unable to register. Please try again.");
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
      <form className="auth-card" onSubmit={handleRegister}>
        <Brand/>
        <p>Your digital life. Privately secured.</p>
        <h1>Create your account</h1>
        {error && <p role="alert">{error}</p>}
        <GoogleButton onError={setError}/>
        <label htmlFor="email">Email address</label>
        <input type="email" id="email" autoComplete="email" placeholder="you@example.com"
          value={email} onChange={e => setEmail(e.target.value)} required/>
        <PasswordInput label="Account password" value={password} change={setPassword} creating/>
        <small>Use at least 8 characters. You will set a separate master password next.</small>
        {password && <Suspense fallback={<small>Checking strength...</small>}><Strength password={password} master={false}/></Suspense>}
        <PasswordInput label="Confirm password" value={confirmPassword} change={setConfirmPassword} creating/>
        <button disabled={!!pending}>
          {pending === "password" ? "Creating account..." : "Create account"}
        </button>

        <p>
          Already have an account?{" "}
          <Link to="/login">Login</Link>
        </p>
      </form>
    </div>
  );
};

export default Register;