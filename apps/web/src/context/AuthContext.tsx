import { authorizeLink, googleSignIn } from "../lib/firebase/google";
import { authSession } from "../lib/security/authSession";
const pendingKey = "securevault.logoutPending";
import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import type { ReactNode } from "react";
  
  import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onIdTokenChanged,
  } from "firebase/auth";
  
  import type { User } from "firebase/auth";
  
  import { auth } from "../lib/firebase/auth";
  import { syncUserWithBackend } from "../services/user.service";
  
  type Pending = "google" | "password" | "link";

  interface AuthContextType {
    pending: Pending | null;
    google: () => Promise<void>;
    confirmLink: (password: string) => Promise<() => Promise<void>>;
    generation: number;
    user: User | null;
    loading: boolean;
    syncError: string | null;
  
    register: (
      email: string,
      password: string
    ) => Promise<void>;
  
    login: (
      email: string,
      password: string
    ) => Promise<void>;
  
    logout: () => Promise<void>;
  }
  
  const AuthContext =
    createContext<AuthContextType | null>(null);
  
  export const AuthProvider = ({
    children,
  }: {
    children: ReactNode;
  }) => {
    const [user, setUser] = useState<User | null>(null);
  
    const [loading, setLoading] = useState(true);
  
    const [syncError, setSyncError] =
      useState<string | null>(null);
  
    const [generation, setGeneration] = useState(0);
    const [logoutState, setLogoutState] = useState<"idle" | "pending" | "failed">(() => {
      try {
        if (sessionStorage.getItem(pendingKey)) return "failed";
      } catch { /* In-memory blocking still applies. */ }
      return authSession.signingOut ? "failed" : "idle";
    });

    useEffect(() => {
      let active = true;
      if (logoutState === "failed") authSession.blockLogout();
      const unsubscribe = onIdTokenChanged(auth, async currentUser => {
        if (!active || currentUser !== auth.currentUser || !authSession.observe(currentUser)) return;
        const version = authSession.generation;
        const current = () => active && authSession.generation === version &&
          auth.currentUser === currentUser;
        setLoading(true);
        setSyncError(null);
        setUser(null);
        setGeneration(version);
        try {
          if (currentUser) await syncUserWithBackend();
          if (current()) setUser(currentUser);
        } catch {
          if (current()) setSyncError("Unable to synchronize your account.");
        } finally {
          if (current()) setLoading(false);
        }
      });
      return () => {
        active = false;
        unsubscribe();
        authSession.invalidate();
      };
    }, []);

    const busy = useRef(false);
    const [pending, setPending] = useState<Pending | null>(null);
    async function run<T>(kind: Pending, action: () => Promise<T>): Promise<T> {
      if (busy.current || authSession.signingOut || loading || syncError ||
          (kind !== "link" && auth.currentUser)) throw new Error("Authentication unavailable");
      busy.current = true;
      setPending(kind);
      try {
        return await action();
      } finally {
        busy.current = false;
        setPending(null);
      }
    }

    const register = (email: string, password: string) => run("password", async () => {
      await createUserWithEmailAndPassword(auth, email, password);
    });
    const login = (email: string, password: string) => run("password", async () => {
      await signInWithEmailAndPassword(auth, email, password);
    });
    const google = () => run("google", googleSignIn);
    const confirmLink = (password: string) => run("link", async () => {
      if (!user) throw new Error("Sign in first");
      const link = await authorizeLink(user, generation, password);
      return () => run("link", link);
    });

    const logout = async () => {
      if (authSession.signingOut && logoutState !== "failed") return;
      authSession.blockLogout();
      setUser(null);
      setSyncError(null);
      setLogoutState("pending");
      try { sessionStorage.setItem(pendingKey, "1"); } catch { /* storage unavailable */ }
      try {
        await auth.authStateReady();
        await signOut(auth);
        if (auth.currentUser) throw new Error("Sign-out incomplete");
        authSession.finishLogout();
        try { sessionStorage.removeItem(pendingKey); } catch { /* fail closed on reload */ }
        setGeneration(authSession.generation);
        setLoading(false);
        setLogoutState("idle");
      } catch {
        setLogoutState("failed");
      }
    };

    if (logoutState !== "idle") {
      return (
        <main className="auth-container">
          <section className="auth-card" role="alert">
            {logoutState === "pending" ? "Signing out..." : (
              <>
                <p>Your vault is locked. Sign-out could not be confirmed.</p>
                <button onClick={() => void logout()}>Retry sign-out</button>
              </>
            )}
          </section>
        </main>
      );
    }

    return (
      <AuthContext.Provider
        value={{
          generation,
          user,
          loading,
          syncError,
          pending,
          google,
          confirmLink,
          register,
          login,
          logout,
        }}
      >
        {children}
      </AuthContext.Provider>
    );
  };
  
  export const useAuth = () => {
    const context = useContext(AuthContext);
  
    if (!context) {
      throw new Error(
        "useAuth must be used inside AuthProvider"
      );
    }
  
    return context;
  };