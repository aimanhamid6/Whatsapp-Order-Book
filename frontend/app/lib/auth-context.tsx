"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AccountUser, AuthSession, getCurrentUser, logoutAccount } from "./api";

type AuthState = {
  user: AccountUser | null;
  loading: boolean;
  acceptSession: (session: AuthSession) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    window.localStorage.removeItem("whatsapp-order-book-token");
    setUser(null);
  }, []);

  useEffect(() => {
    const token = window.localStorage.getItem("whatsapp-order-book-token");
    const onExpired = () => clearSession();
    window.addEventListener("whatsapp-order-book-auth-expired", onExpired);
    if (!token) { setLoading(false); return () => window.removeEventListener("whatsapp-order-book-auth-expired", onExpired); }
    getCurrentUser().then(setUser).catch(clearSession).finally(() => setLoading(false));
    return () => window.removeEventListener("whatsapp-order-book-auth-expired", onExpired);
  }, [clearSession]);

  const acceptSession = useCallback((session: AuthSession) => {
    window.localStorage.setItem("whatsapp-order-book-token", session.access_token);
    setUser(session.user);
  }, []);

  const logout = useCallback(async () => {
    try { if (window.localStorage.getItem("whatsapp-order-book-token")) await logoutAccount(); }
    catch { /* Clear the local token even if the API cannot be reached. */ }
    finally { clearSession(); }
  }, [clearSession]);

  const value = useMemo(() => ({ user, loading, acceptSession, logout }), [user, loading, acceptSession, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
