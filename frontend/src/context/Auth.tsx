import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "../lib/api";
import type { User } from "../lib/types";

interface AuthCtx {
  user: User | null; loading: boolean; isStaff: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => void;
}
const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) return;
    api.get<User>("/api/auth/me").then((r) => setUser(r.data)).catch(() => tokenStore.clear()).finally(() => setLoading(false));
  }, [logout]);

  const finish = (data: { accecc_token: string; user: User }) => { tokenStore.set(data.accecc_token); setUser(data.user); return data.user; };
  const value = useMemo<AuthCtx>(() => ({
    user, loading, isStaff: user?.role === "agent" || user?.role === "admin",
    login: async (email, password) => finish((await api.post("/api/auth/login", { email, password })).data),
    register: async (name, email, password) => finish((await api.post("/api/auth/register", { name, email, password })).data),
    logout,
  }), [user, loading, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
};
