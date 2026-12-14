export class AppError extends Error {
  public readonly status?: number;
  public readonly code?: string | number;
  public readonly payload?: unknown;

  constructor(message: string, status?: number, code?: string | number, payload?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export class SessionExpiredError extends AppError {
  constructor(message = "登录状态已过期，请重新登录") {
    super(message, 401, "SESSION_EXPIRED");
    this.name = "SessionExpiredError";
  }
}
