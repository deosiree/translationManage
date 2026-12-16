import { z } from "zod";
import { goRequest } from "@/shared/http/goClient";
import type { AuthPort } from "../domain/port";
import {
  type AuthSession,
  DEFAULT_WORKBENCH_MENUS,
  type LoginCredentials,
  MenuNodeSchema,
  PermissionCodeSchema,
} from "../domain/types";

const GoLoginPayloadSchema = z.object({
  token: z.string().min(1),
  user: z.object({
    id: z.string(),
    username: z.string(),
    display_name: z.string().optional(),
    displayName: z.string().optional(),
    department: z.string().optional(),
    role_names: z.array(z.string()).optional(),
    roleNames: z.array(z.string()).optional(),
    is_admin: z.boolean().optional(),
    isAdmin: z.boolean().optional(),
    permissions: z.array(PermissionCodeSchema).optional(),
  }),
  menus: z.array(MenuNodeSchema).optional(),
});

/** Standard REST auth adapter reserved for future Go backend switch. */
export class GoAuthAdapter implements AuthPort {
  public readonly provider = "go" as const;

  async login(credentials: LoginCredentials): Promise<AuthSession> {
    const raw = await goRequest<unknown>("/v1/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    const parsed = GoLoginPayloadSchema.parse(raw);
    const roleNames = parsed.user.roleNames ?? parsed.user.role_names ?? [];
    const isAdmin =
      parsed.user.isAdmin ??
      parsed.user.is_admin ??
      roleNames.some((role) => role.includes("管理员") || role.toLowerCase().includes("admin"));

    return {
      token: parsed.token,
      provider: "go",
      user: {
        id: parsed.user.id,
        username: parsed.user.username,
        displayName: parsed.user.displayName ?? parsed.user.display_name ?? parsed.user.username,
        department: parsed.user.department ?? "默认部门",
        roleNames,
        isAdmin,
        permissions:
          parsed.user.permissions ??
          (isAdmin
            ? [
                "entries:review",
                "glossary:switchScope",
                "glossary:delete",
                "sync:read",
                "sync:execute",
                "sync:conflict",
                "sync:terminate",
              ]
            : ["sync:read"]),
      },
      menus: parsed.menus ?? [...DEFAULT_WORKBENCH_MENUS],
    };
  }

  async logout(token: string | null): Promise<void> {
    if (!token) return;
    try {
      await goRequest("/v1/auth/logout", { method: "POST" });
    } catch {
      // Ignore logout network error and still clear local session
    }
  }
}
