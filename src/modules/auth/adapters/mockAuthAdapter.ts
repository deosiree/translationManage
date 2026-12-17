import { AppError } from "@/shared/http/errors";
import type { AuthPort } from "../domain/port";
import {
  type AuthSession,
  DEFAULT_WORKBENCH_MENUS,
  type LoginCredentials,
  type MockPresetAccount,
  type PermissionCode,
} from "../domain/types";

const PRESET_PROFILES: Record<
  MockPresetAccount,
  {
    username: string;
    displayName: string;
    department: string;
    roleNames: string[];
    isAdmin: boolean;
    permissions: PermissionCode[];
  }
> = {
  admin: {
    username: "admin",
    displayName: "系统管理员",
    department: "通用平台部",
    roleNames: ["系统管理员"],
    isAdmin: true,
    permissions: [
      "entries:read",
      "entries:edit",
      "entries:review",
      "glossary:switchScope",
      "glossary:delete",
      "sync:read",
      "sync:execute",
      "sync:conflict",
      "sync:terminate",
    ],
  },
  reviewer: {
    username: "reviewer",
    displayName: "跨部门审核员",
    department: "测试部",
    roleNames: ["术语审核员"],
    isAdmin: false,
    permissions: [
      "entries:read",
      "entries:review",
      "glossary:switchScope",
      "sync:read",
      "sync:conflict",
    ],
  },
  translator: {
    username: "translator",
    displayName: "普通译员",
    department: "通用平台部",
    roleNames: ["翻译员"],
    isAdmin: false,
    permissions: ["entries:read", "entries:edit", "sync:read", "sync:execute"],
  },
  businessUser: {
    username: "business-user",
    displayName: "普通业务用户",
    department: "通用平台部",
    roleNames: ["普通业务用户"],
    isAdmin: false,
    permissions: [],
  },
  readOnlyAuditor: {
    username: "read-only-auditor",
    displayName: "测试科只读审计员",
    department: "测试科",
    roleNames: ["只读审计员"],
    isAdmin: false,
    permissions: [],
  },
};

function buildMockSession(preset: MockPresetAccount, customUsername?: string): AuthSession {
  const profile = PRESET_PROFILES[preset];
  const username = customUsername || profile.username;
  return {
    token: `mock-jwt-${preset}-${Date.now()}`,
    provider: "mock",
    user: {
      id:
        preset === "admin"
          ? "u-admin"
          : preset === "reviewer"
            ? "u-reviewer"
            : preset === "businessUser"
              ? "u-business-user"
              : preset === "readOnlyAuditor"
                ? "u-read-only-auditor"
                : `u-${username}`,
      username,
      displayName:
        customUsername && (preset === "translator" || preset === "businessUser")
          ? customUsername
          : profile.displayName,
      department: profile.department,
      roleNames: [...profile.roleNames],
      isAdmin: profile.isAdmin,
      permissions: [...profile.permissions],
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
          permissions: [],
        },
        menus: [],
      };
    }

    const lower = username.toLowerCase();
    const preset: MockPresetAccount = lower.includes("admin")
      ? "admin"
      : lower.includes("reviewer")
        ? "reviewer"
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
