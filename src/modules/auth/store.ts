import { create } from "zustand";
import { queryClient } from "@/app/queryClient";
import { authStorage, request } from "@/shared/api/client";

export interface AuthUser {
  id: string;
  name: string;
  role?: string;
}

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (payload: { username: string; password: string }) => Promise<void>;
  setSession: (token: string, user?: AuthUser | null) => void;
  logout: () => Promise<void>;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: authStorage.getToken(),
  user: null,
  isAuthenticated: Boolean(authStorage.getToken()),

  setSession(token, user = null) {
    authStorage.setToken(token);
    set({ token, user, isAuthenticated: true });
  },

  async login(payload) {
    const res = await request<{ token?: string; access_token?: string; user?: AuthUser }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
    const nextToken = res?.token || res?.access_token || "session-active";
    authStorage.setToken(nextToken);
    set({
      token: nextToken,
      user: res?.user ?? { id: "current", name: payload.username },
      isAuthenticated: true,
    });
  },

  clearSession() {
    authStorage.clearToken();
    queryClient.clear();
    set({ token: null, user: null, isAuthenticated: false });
  },

  async logout() {
    const currentToken = get().token;
    if (currentToken) {
      try {
        await request("/auth/logout", { method: "POST" });
      } catch {
        // Ignore logout endpoint errors and always clear local session
      }
    }
    get().clearSession();
  },
}));
