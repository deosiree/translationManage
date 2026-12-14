import { AppError } from "@/shared/http/errors";
import type { AuthPort } from "../domain/port";
import {
  type AuthSession,
  DEFAULT_WORKBENCH_MENUS,
  type LoginCredentials,
  type MockPresetAccount,
} from "../domain/types";

function buildMockSession(preset: MockPresetAccount, customUsername?: string): AuthSession {
  const isAdmin = preset === "admin";
  const username = customUsername || (isAdmin ? "admin" : "translator");
  return {
    token: `mock-jwt-${preset}-${Date.now()}`,
    provider: "mock",
    user: {
      id: isAdmin ? "u-admin" : `u-${username}`,
      username,
      displayName: isAdmin ? "系统管理员" : customUsername || "普通译员",
      department: "通用平台部",
      roleNames: isAdmin ? ["系统管理员"] : ["翻译员"],
      isAdmin,
    },
    menus: [...DEFAULT_WORKBENCH_MENUS],
  };
}

export class MockAuthAdapter implements AuthPort {
  public readonly provider = "mock" as const;

  async login(credentials: LoginCredentials): Promise<AuthSession> {
    const username = credentials.username.trim();
    const password = credentials.password.trim();

    if (!username || !password) {
      throw new AppError("请输入用户名和密码", 400);
    }

    if (password === "wrong") {
      throw new AppError("用户名或密码错误（Mock 失败演示）", 401);
    }

    if (username.toLowerCase() === "noperm") {
      return {
        token: `mock-jwt-noperm-${Date.now()}`,
        provider: "mock",
        user: {
          id: "u-noperm",
          username: "noperm",
          displayName: "无权限测试账号",
          department: "访客分组",
          roleNames: [],
          isAdmin: false,
        },
        menus: [],
      };
    }

    const preset: MockPresetAccount = username.toLowerCase().includes("admin")
      ? "admin"
      : "translator";
    return buildMockSession(preset, username);
  }

  async quickLogin(preset: MockPresetAccount): Promise<AuthSession> {
    return buildMockSession(preset);
  }

  async logout(): Promise<void> {
    // Mock mode has no remote logout endpoint
  }
}
