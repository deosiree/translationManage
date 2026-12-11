export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string | number;
  public readonly payload?: unknown;

  constructor(message: string, status: number, code?: string | number, payload?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export interface GoApiResponse<T> {
  code?: number | string;
  message?: string;
  msg?: string;
  data: T;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";
const TOKEN_STORAGE_KEY = "translation_auth_token";

export const authStorage = {
  getToken(): string | null {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  },
  setToken(token: string): void {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  },
  clearToken(): void {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  },
};

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
  const headers = new Headers(init.headers);

  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const token = authStorage.getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: init.credentials ?? "include",
  });

  if (response.status === 401) {
    authStorage.clearToken();
    onUnauthorized?.();
    throw new ApiError("登录状态已过期，请重新登录", 401);
  }

  const contentType = response.headers.get("content-type") || "";
  const rawBody = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const errMsg =
      (typeof rawBody === "object" && rawBody !== null && ("message" in rawBody || "msg" in rawBody)
        ? String(
            (rawBody as { message?: unknown; msg?: unknown }).message ??
              (rawBody as { msg?: unknown }).msg
          )
        : "") || `请求失败 (${response.status})`;
    throw new ApiError(errMsg, response.status, undefined, rawBody);
  }

  if (rawBody && typeof rawBody === "object" && "data" in rawBody) {
    const wrapped = rawBody as GoApiResponse<T>;
    if (
      wrapped.code !== undefined &&
      wrapped.code !== 0 &&
      wrapped.code !== 200 &&
      wrapped.code !== "0"
    ) {
      throw new ApiError(
        wrapped.message || wrapped.msg || "业务处理失败",
        response.status,
        wrapped.code,
        wrapped
      );
    }
    return wrapped.data;
  }

  return rawBody as T;
}
