import { z } from "zod";

export const MenuNodeSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
});
export type MenuNode = z.infer<typeof MenuNodeSchema>;

export const PermissionCodeSchema = z.enum([
  "entries:read",
  "entries:edit",
  "entries:review",
  "glossary:switchScope",
  "glossary:delete",
  "sync:read",
  "sync:execute",
  "sync:conflict",
  "sync:terminate",
]);
export type PermissionCode = z.infer<typeof PermissionCodeSchema>;

export const SessionUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  displayName: z.string(),
  department: z.string(),
  roleNames: z.array(z.string()),
  isAdmin: z.boolean(),
  permissions: z.array(PermissionCodeSchema).default([]),
});
export type SessionUser = z.infer<typeof SessionUserSchema>;

export function hasPermission(user: SessionUser | null | undefined, code: PermissionCode): boolean {
  return Boolean(user?.permissions.includes(code));
}

export const AuthSessionSchema = z.object({
  token: z.string().min(1),
  provider: z.enum(["mock", "go"]),
  user: SessionUserSchema,
  menus: z.array(MenuNodeSchema),
});
export type AuthSession = z.infer<typeof AuthSessionSchema>;

export interface LoginCredentials {
  username: string;
  password: string;
}

export type MockPresetAccount =
  "admin" | "reviewer" | "translator" | "businessUser" | "readOnlyAuditor";

export const DEFAULT_WORKBENCH_MENUS: readonly MenuNode[] = [
  { id: "dashboard", name: "首页", path: "/dashboard" },
  { id: "sync", name: "同步管理", path: "/sync" },
  { id: "entries", name: "词条管理", path: "/entries" },
  { id: "glossary", name: "术语库管理", path: "/glossary" },
  { id: "config", name: "配置管理", path: "/config" },
];
