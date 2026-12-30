// src/components/auth-provider.tsx
"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AuthPayload, AuthUser } from "@/lib/auth";
import { fetchMe, logout as apiLogout, refreshAccessToken } from "@/lib/auth";
import { ApiError, configureSessionRecovery } from "@/lib/api";
import { createSessionController, sessionNeedsRenewal } from "@/lib/session-controller";
import { clearSessionHint, setSessionHint } from "@/lib/session-cookie";

type AuthContextValue = {
  token: string | null;
  user: AuthUser | null;
  isReady: boolean;
  setSession: (payload: AuthPayload) => void;
  clearSession: () => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
};
const AuthContext = createContext<AuthContextValue | null>(null);
const SESSION_EVENT_KEY = "zario.session-change";

async function withSessionLock<T>(operation: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request("zario-session-refresh", operation)
    : operation();
}

function broadcastSessionChange(kind: "login" | "logout") {
  // A non-secret event only. Credentials and user details never enter storage.
  try { localStorage.setItem(SESSION_EVENT_KEY, JSON.stringify({ kind, at: Date.now(), nonce: Math.random() })); } catch { /* storage may be disabled */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSessionState] = useState<AuthPayload | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [controller] = useState(() => createSessionController({
    renew: () => withSessionLock(async () => {
      const accessToken = await refreshAccessToken();
      const user = await fetchMe(accessToken, true);
      return { accessToken, user };
    }),
    changed(next) {
      if (!next) {
        clearSessionHint();
        void queryClient.cancelQueries();
        queryClient.clear();
      } else setSessionHint(next.user.isEmailVerified);
      setSessionState(next);
    },
    terminal: (error) => error instanceof ApiError && [401, 403].includes(error.statusCode),
  }));

  useEffect(() => {
    let cancelled = false;
    configureSessionRecovery(controller);
    try { localStorage.removeItem("zario.accessToken"); } catch { /* storage may be disabled */ }
    controller.restore().catch(() => {
      // The controller already clears rejected sessions. A late bootstrap
      // failure must not clear a newer login received from another tab.
      if (!cancelled && !controller.get()) clearSessionHint();
    }).finally(() => { if (!cancelled) setIsReady(true); });

    function receiveChange(event: StorageEvent) {
      if (event.key !== SESSION_EVENT_KEY || !event.newValue) return;
      try {
        const { kind } = JSON.parse(event.newValue);
        if (kind !== "login" && kind !== "logout") return;
        controller.clear();
        if (kind === "login") {
          setIsReady(false);
          controller.restore().catch(() => {}).finally(() => setIsReady(true));
        }
      } catch { /* ignore unrelated/malformed storage events */ }
    }
    window.addEventListener("storage", receiveChange);
    return () => {
      cancelled = true;
      configureSessionRecovery(null);
      window.removeEventListener("storage", receiveChange);
    };
  }, [controller]);

  useEffect(() => {
    if (!session) return;
    function renewWhenNeeded() {
      const current = controller.get();
      if (current && sessionNeedsRenewal(current.accessToken)) void controller.restore().catch(() => {});
    }
    const timer = setInterval(renewWhenNeeded, 30_000);
    window.addEventListener("focus", renewWhenNeeded);
    return () => { clearInterval(timer); window.removeEventListener("focus", renewWhenNeeded); };
  }, [controller, session]);

  const clearSession = useCallback(() => {
    controller.clear();
    broadcastSessionChange("logout");
  }, [controller]);

  const value = useMemo<AuthContextValue>(() => ({
    token: session?.accessToken ?? null,
    user: session?.user ?? null,
    isReady,
    setSession(payload) {
      // Queries are often keyed by entity rather than account. Never carry a
      // previous owner's cached data into a newly signed-in workspace.
      void queryClient.cancelQueries();
      queryClient.clear();
      controller.set(payload);
      broadcastSessionChange("login");
    },
    clearSession,
    async logout() {
      // Wait behind any cookie rotation. A failed request stays visible rather
      // than pretending the server session was revoked successfully.
      await withSessionLock(() => apiLogout(controller.get()?.accessToken));
      clearSession();
    },
    async refreshUser() {
      const current = controller.get();
      if (!current) return null;
      try {
        const user = await fetchMe(current.accessToken);
        const latest = controller.get();
        if (!latest || latest.user.id !== user.id) return null;
        // Profile updates must not overwrite a concurrently renewed token.
        controller.updateUser(user);
        return user;
      } catch { return null; }
    },
  }), [controller, session, isReady, clearSession, queryClient]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
