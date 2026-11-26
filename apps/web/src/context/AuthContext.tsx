import {
    createContext,
    useContext,
    useEffect,
    useState,
  } from "react";
  
  import type { ReactNode } from "react";
  
  import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
  } from "firebase/auth";
  
  import type { User } from "firebase/auth";
  
  import { auth } from "../lib/firebase/auth";
  import { syncUserWithBackend } from "../services/user.service";
  
  interface AuthContextType {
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
  
    useEffect(() => {
      let active = true;
      let version = 0;
  
      const unsubscribe = onAuthStateChanged(
        auth,
        async (currentUser) => {
          const currentVersion = ++version;
  
          setLoading(true);
          setSyncError(null);
          setUser(null);
  
          try {
            if (currentUser) {
              await syncUserWithBackend();
            }
  
            if (active && currentVersion === version) {
              setUser(currentUser);
            }
          } catch {
            if (active && currentVersion === version) {
              setSyncError(
                "Unable to synchronize your account."
              );
            }
          } finally {
            if (active && currentVersion === version) {
              setLoading(false);
            }
          }
        }
      );
  
      return () => {
        active = false;
        unsubscribe();
      };
    }, []);
  
    const register = async (
      email: string,
      password: string
    ) => {
      await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
    };
  
    const login = async (
      email: string,
      password: string
    ) => {
      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
    };
  
    const logout = async () => {
      await signOut(auth);
    };
  
    return (
      <AuthContext.Provider
        value={{
          user,
          loading,
          syncError,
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