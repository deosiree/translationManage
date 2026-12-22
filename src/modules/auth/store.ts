import { create } from "zustand";
import { queryClient } from "@/app/queryClient";
import { getAuthPort } from "./adapters";
import {
  type AuthSession,
  AuthSessionSchema,
  type LoginCredentials,
  type MenuNode,
  type MockPresetAccount,
  type SessionUser,
} from "./domain/types";

export const AUTH_STORAGE_KEY = "tm_auth_session_v1";

function loadStoredSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = AuthSessionSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // Fall through to remove corrupt session entry
  }
  window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  return null;
}

function saveStoredSession(session: AuthSession | null): void {
  if (typeof window === "undefined") return;
  if (!session) {
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }
  window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export type SafeRedirectTarget =
  "/dashboard" | "/entries" | "/public-entries" | "/glossary" | "/config";
const SAFE_REDIRECT_TARGETS: readonly SafeRedirectTarget[] = [
  "/dashboard",
  "/entries",
  "/public-entries",
  "/glossary",
  "/config",
];

export function resolveSafeRedirect(raw?: string): SafeRedirectTarget {
  if (!raw?.startsWith("/") || raw.startsWith("//") || raw.startsWith("/login")) {
    return "/dashboard";
  }
  if (raw === "/sync" || raw.startsWith("/sync/")) {
    return "/entries";
  }
  const matched = SAFE_REDIRECT_TARGETS.find((route) => route === raw);
  return matched ?? "/dashboard";
}

interface AuthState {
  session: AuthSession | null;
  token: string | null;
  user: SessionUser | null;
  menus: MenuNode[];
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<AuthSession>;
  quickLogin: (preset: MockPresetAccount) => Promise<AuthSession>;
  logout: () => Promise<void>;
  clearSession: () => void;
  hydrateFromStorage: () => void;
}

const initialSession = loadStoredSession();

export const useAuthStore = create<AuthState>((set, get) => ({
  session: initialSession,
  token: initialSession?.token ?? null,
  user: initialSession?.user ?? null,
  menus: initialSession?.menus ?? [],
  isAuthenticated: Boolean(initialSession?.token),

  hydrateFromStorage() {
    const stored = loadStoredSession();
    set({
      session: stored,
      token: stored?.token ?? null,
      user: stored?.user ?? null,
      menus: stored?.menus ?? [],
      isAuthenticated: Boolean(stored?.token),
    });
  },

  async login(credentials) {
    const nextSession = await getAuthPort().login(credentials);
    saveStoredSession(nextSession);
    set({
      session: nextSession,
      token: nextSession.token,
      user: nextSession.user,
      menus: nextSession.menus,
      isAuthenticated: true,
    });
    return nextSession;
  },

  async quickLogin(preset) {
    const port = getAuthPort("mock");
    if (!port.quickLogin) {
      throw new Error("当前认证适配器不支持快捷 Mock 登录");
    }
    const nextSession = await port.quickLogin(preset);
    saveStoredSession(nextSession);
    set({
      session: nextSession,
      token: nextSession.token,
      user: nextSession.user,
      menus: nextSession.menus,
      isAuthenticated: true,
    });
    return nextSession;
  },

  clearSession() {
    saveStoredSession(null);
    queryClient.clear();
    set({
      session: null,
      token: null,
      user: null,
      menus: [],
      isAuthenticated: false,
    });
  },

  async logout() {
    const current = get().session;
    if (current) {
      await getAuthPort(current.provider).logout(current.token);
    }
    get().clearSession();
  },
}));
