import { env } from "@/shared/config/env";
import { AppError, SessionExpiredError } from "./errors";

export interface GoEnvelope<T> {
  code?: number | string;
  message?: string;
  data: T;
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;
let tokenReader: (() => string | null) | null = null;

export function setGoUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export function setGoTokenReader(reader: (() => string | null) | null): void {
  tokenReader = reader;
}

function buildGoUrl(path: string): string {
  const base = env.goApiTarget.startsWith("http") ? "/api" : env.goApiTarget;
  return `${base.replace(/\/$/, "")}/${path.replace(/^\//, "")}`;
}

function extractMessage(payload: unknown): string | null {
  if (typeof payload === "object" && payload !== null && "message" in payload) {
    const msg = (payload as { message?: unknown }).message;
    return typeof msg === "string" && msg.trim() ? msg : null;
  }
  return null;
}

/** Standard REST request client reserved for future Go backend integration. */
export async function goRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const token = tokenReader?.();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(buildGoUrl(path), {
    ...init,
    headers,
    credentials: init.credentials ?? "include",
  });

  if (response.status === 401) {
    onUnauthorized?.();
    throw new SessionExpiredError();
  }

  const contentType = response.headers.get("content-type") || "";
  const rawBody = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    throw new AppError(
      extractMessage(rawBody) ?? `请求失败 (${response.status})`,
      response.status,
      undefined,
      rawBody
    );
  }

  if (rawBody && typeof rawBody === "object" && "data" in rawBody) {
    const wrapped = rawBody as GoEnvelope<T>;
    if (
      wrapped.code !== undefined &&
      wrapped.code !== 0 &&
      wrapped.code !== 200 &&
      wrapped.code !== "0"
    ) {
      throw new AppError(wrapped.message || "业务处理失败", response.status, wrapped.code, wrapped);
    }
    return wrapped.data;
  }

  return rawBody as T;
}
